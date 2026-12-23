/**
 * Lire la liste d'un utilisateur : une liste publique d'AniList par son pseudo, ou les œuvres d'un
 * export MyAnimeList, cherchées source par source (décision 0006).
 */
import type { SearchResult, UncoveredReason } from '#shared/types/search'
import type { Category } from '#shared/types/tierlist'
import { sourceUrl } from '#shared/utils/sources'
import { aniListRequest, aniListToResult, categoryOf, MEDIA_SUMMARY_FIELDS, uncoveredReason, type AniListMedia } from '../search/anilist'
import { kitsuByMalIds, kitsuCategory, kitsuToResult, kitsuUncoveredReason } from '../search/kitsu'
import { exactTitleMatch, toMediaSummary } from '../search/merge'
import { fetchRoute, SourceError } from '../search/request'
import type { MalEntry } from './malXml'
import { normalizeStatus, type ImportEntry } from './plan'

export interface ImportProgress {
  done: number
  total?: number
  /** Secondes à attendre avant que la source réponde de nouveau. */
  waiting?: number
  /** Source où sont cherchées les œuvres qu'AniList n'a pas ; absente pendant la recherche sur AniList. */
  stage?: 'kitsu' | 'mangaupdates'
}

type Report = (progress: ImportProgress) => void

/**
 * Une œuvre de la liste de l'utilisateur qu'aucune tierlist ne prend, nommée dans la revue pour ne
 * pas disparaître.
 */
export interface UncoveredWork {
  title: string
  reason: UncoveredReason
  url: string | null
}

const MAX_TRIES = 6

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms)
    signal?.addEventListener('abort', () => {
      clearTimeout(timer)
      reject(signal.reason)
    }, { once: true })
  })
}

/**
 * Une requête qui attend la fin d'une limite au lieu d'échouer (un import en fait beaucoup) : celle
 * d'AniList, ou celle de notre serveur quand une source est occupée (503) ou que ce visiteur
 * demande trop (429).
 */
async function patiently<T>(request: () => Promise<T>, report: (seconds: number) => void, signal?: AbortSignal): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await request()
    }
    catch (error) {
      if (!(error instanceof SourceError) || (error.status !== 429 && error.status !== 503) || attempt >= MAX_TRIES) throw error
      const seconds = error.retryAfter ?? 60
      for (let left = seconds; left > 0; left--) {
        report(left)
        await sleep(1000, signal)
      }
    }
  }
}

/** Le type de liste d'AniList qui contient une catégorie. */
export function aniListTypeOf(category: Category): 'ANIME' | 'MANGA' {
  return category === 'anime' ? 'ANIME' : 'MANGA'
}

/** L'entrée d'import d'une œuvre trouvée, ou null quand son statut est inconnu. `score` sur 100. */
function toEntry(result: SearchResult, status: string, score: number | null): ImportEntry | null {
  const normalized = normalizeStatus(status)
  if (!normalized) return null
  return { media: toMediaSummary(result), score: score && score > 0 ? Math.min(100, Math.round(score)) : null, status: normalized }
}

/** Une œuvre d'AniList prête à classer, ou pourquoi aucune tierlist ne la prend. */
function aniListMatch(media: AniListMedia): SearchResult | UncoveredReason {
  return uncoveredReason(media) ?? aniListToResult(media, categoryOf(media)!)
}

interface ListCollection {
  MediaListCollection: {
    hasNextChunk: boolean
    lists: { entries: { status: string, score: number | null, media: AniListMedia }[] }[]
  }
}

const PER_CHUNK = 500
const MAX_CHUNKS = 40

/**
 * Toutes les œuvres d'une liste publique d'AniList, une fois chacune (les listes personnalisées les
 * répètent).
 */
export async function fetchAniListEntries(
  userName: string,
  type: 'ANIME' | 'MANGA',
  report: Report,
  signal?: AbortSignal,
): Promise<{ entries: ImportEntry[], uncovered: UncoveredWork[] }> {
  const query = `query ($userName: String, $type: MediaType, $chunk: Int) {
    MediaListCollection(userName: $userName, type: $type, chunk: $chunk, perChunk: ${PER_CHUNK}) {
      hasNextChunk
      lists { entries { status score(format: POINT_100) media { ${MEDIA_SUMMARY_FIELDS} } } }
    }
  }`
  const entries = new Map<number, ImportEntry>()
  const uncovered = new Map<number, UncoveredWork>()
  for (let chunk = 1; chunk <= MAX_CHUNKS; chunk++) {
    const data = await patiently(
      () => aniListRequest<ListCollection>(query, { userName, type, chunk }, signal),
      waiting => report({ done: entries.size, waiting }),
      signal,
    )
    for (const list of data.MediaListCollection.lists) {
      for (const entry of list.entries) {
        const { media } = entry
        if (entries.has(media.id) || uncovered.has(media.id)) continue
        const match = aniListMatch(media)
        if (typeof match === 'string') {
          const title = media.title?.english || media.title?.romaji || media.title?.native || `AniList #${media.id}`
          uncovered.set(media.id, { title, reason: match, url: sourceUrl({ provider: 'anilist', id: String(media.id) }, type === 'ANIME' ? 'anime' : 'manga') })
          continue
        }
        const converted = toEntry(match, entry.status, entry.score)
        if (converted) entries.set(media.id, converted)
      }
    }
    report({ done: entries.size })
    if (!data.MediaListCollection.hasNextChunk) break
  }
  return { entries: [...entries.values()], uncovered: [...uncovered.values()] }
}

const BATCH = 50
/**
 * Les recherches par titre sur MangaUpdates passent par notre serveur, qui en accepte environ 30
 * par minute et par visiteur : au-delà, l'import attend puis continue. Ce plafond borne seulement
 * l'attente (environ 7 min).
 */
const MAX_TITLE_LOOKUPS = 200

type MalKind = 'anime' | 'manga'

interface LookupContext {
  kind: MalKind
  /** Œuvres déjà trouvées, pour distinguer deux œuvres du même titre. */
  known: readonly SearchResult[]
  report: (progress: { done?: number, waiting?: number }) => void
  signal?: AbortSignal
}

/**
 * Cherche des œuvres de l'export sur une source. La réponse donne, par identifiant MAL, l'œuvre
 * trouvée ou pourquoi aucune tierlist ne la prend ; celles que la source ne connaît pas n'y sont pas.
 */
type Lookup = (wanted: MalEntry[], context: LookupContext) => Promise<Map<string, SearchResult | UncoveredReason>>

/** Par identifiant MAL, 50 par requête. C'est la source principale : son échec arrête l'import. */
const onAniList: Lookup = async (wanted, { kind, report, signal }) => {
  const query = `query ($ids: [Int], $type: MediaType) {
    Page(perPage: ${BATCH}) { media(idMal_in: $ids, type: $type) { ${MEDIA_SUMMARY_FIELDS} } }
  }`
  const matches = new Map<string, SearchResult | UncoveredReason>()
  for (let start = 0; start < wanted.length; start += BATCH) {
    const ids = wanted.slice(start, start + BATCH).map(entry => Number(entry.malId))
    const data = await patiently(
      () => aniListRequest<{ Page: { media: AniListMedia[] } }>(query, { ids, type: aniListTypeOf(kind) }, signal),
      waiting => report({ done: start, waiting }),
      signal,
    )
    for (const media of data.Page.media) {
      if (media.idMal) matches.set(String(media.idMal), aniListMatch(media))
    }
    report({ done: Math.min(start + BATCH, wanted.length) })
  }
  return matches
}

/** Par identifiant MAL. Un échec laisse seulement plus d'œuvres introuvables. */
const onKitsu: Lookup = async (wanted, { kind, signal }) => {
  try {
    const works = await kitsuByMalIds(kind, wanted.map(entry => entry.malId), signal)
    return new Map([...works].map(([malId, media]) =>
      [malId, kitsuUncoveredReason(media) ?? kitsuToResult(media, kitsuCategory(media)!, media.included)]))
  }
  catch (error) {
    if (signal?.aborted) throw error
    return new Map()
  }
}

/** Par titre exact, faute d'identifiant MAL sur cette source. Un échec garde ce qui est déjà trouvé. */
const onMangaUpdates: Lookup = async (wanted, { known, report, signal }) => {
  const matches = new Map<string, SearchResult>()
  const taken = [...known]
  for (const { malId, title } of wanted.filter(entry => entry.title.trim().length >= 2).slice(0, MAX_TITLE_LOOKUPS)) {
    try {
      const candidates = await patiently(
        () => fetchRoute<SearchResult[]>('/api/mangaupdates/search', { q: title.slice(0, 100), category: 'any' }, signal),
        waiting => report({ done: matches.size, waiting }),
        signal,
      )
      const match = exactTitleMatch(title, candidates, taken)
      if (!match) continue
      matches.set(malId, match)
      taken.push(match)
      report({ done: matches.size })
    }
    catch (error) {
      if (signal?.aborted) throw error
      break
    }
  }
  return matches
}

const LOOKUPS = { anilist: onAniList, kitsu: onKitsu, mangaupdates: onMangaUpdates }

/** Sources où chercher les œuvres d'un export, dans l'ordre (MangaUpdates ne connaît pas les anime). */
export const MAL_SOURCES: Record<MalKind, (keyof typeof LOOKUPS)[]> = {
  anime: ['anilist', 'kitsu'],
  manga: ['anilist', 'kitsu', 'mangaupdates'],
}

/**
 * Trouve les œuvres d'un export MyAnimeList : chaque source cherche celles que les précédentes
 * n'ont pas. Les œuvres introuvables et celles qu'aucune tierlist ne prend sont rendues à part,
 * avec leur titre MAL, pour que l'utilisateur le sache.
 */
export async function resolveMalEntries(
  kind: MalKind,
  malEntries: MalEntry[],
  report: Report,
  signal?: AbortSignal,
): Promise<{ entries: ImportEntry[], missing: MalEntry[], uncovered: UncoveredWork[] }> {
  const unique = [...new Map(malEntries.map(entry => [entry.malId, entry])).values()]
  const entries: ImportEntry[] = []
  const uncovered: UncoveredWork[] = []
  const known: SearchResult[] = []
  let missing = unique
  for (const source of MAL_SOURCES[kind]) {
    if (!missing.length) break
    const before = unique.length - missing.length
    const progress = ({ done = 0, waiting }: { done?: number, waiting?: number }) => report({
      done: before + done, total: unique.length, waiting, stage: source === 'anilist' ? undefined : source,
    })
    progress({})
    const matches = await LOOKUPS[source](missing, { kind, known, report: progress, signal })
    missing = missing.filter((malEntry) => {
      const match = matches.get(malEntry.malId)
      if (!match) return true
      if (typeof match === 'string') {
        uncovered.push({ title: malEntry.title, reason: match, url: sourceUrl({ provider: 'mal', id: malEntry.malId }, kind) })
        return false
      }
      known.push(match)
      const entry = toEntry(match, malEntry.status ?? 'completed', malEntry.score * 10)
      if (entry) entries.push(entry)
      return false
    })
  }
  return { entries, missing, uncovered }
}

/** Raison lisible de l'échec d'un import. */
export function importErrorMessage(error: unknown, userName?: string): string {
  if (error instanceof SourceError) {
    if (error.status === 404 && userName) return `No AniList user is called “${userName}”.`
    if (/private/i.test(error.message)) return 'This AniList list is private. Only public lists can be imported.'
    if (error.status === 429) return 'AniList is busy. Try again in a minute.'
    if (error.status === 0) return 'AniList could not be reached. Check your connection.'
    return `AniList refused the request: ${error.message}`
  }
  return error instanceof Error ? error.message : String(error)
}
