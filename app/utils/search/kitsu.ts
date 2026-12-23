/**
 * Kitsu (JSON:API, CORS ouvert, sans clé) : appelé depuis le navigateur, comme AniList. Il connaît
 * les œuvres que seul MyAnimeList liste (saisons coupées en deux, prologues, épisodes spéciaux…) et
 * les relie à leurs identifiants MAL et AniList : elles fusionnent avec les résultats d'AniList au
 * lieu d'apparaître deux fois.
 */
import type { MediaDetails, SearchResult, UncoveredReason } from '#shared/types/search'
import type { Category, ExternalRef } from '#shared/types/tierlist'
import { plainText, workFacts } from '#shared/utils/text'
import { SourceError } from './request'

export const KITSU_API = 'https://kitsu.app/api/edge'
const PER_PAGE = 10
/** Une page de Kitsu contient 20 éléments au plus. */
const MAX_PAGE = 20

export type KitsuKind = 'anime' | 'manga'

export interface KitsuMedia {
  id: string
  type: KitsuKind
  attributes: {
    canonicalTitle?: string | null
    titles?: Record<string, string | null> | null
    abbreviatedTitles?: (string | null)[] | null
    startDate?: string | null
    subtype?: string | null
    status?: string | null
    synopsis?: string | null
    nsfw?: boolean | null
    ageRating?: string | null
    episodeCount?: number | null
    chapterCount?: number | null
    volumeCount?: number | null
    posterImage?: { small?: string | null, medium?: string | null } | null
  }
  relationships?: { mappings?: { data?: { id: string }[] | null } | null } | null
}

export interface KitsuMapping {
  id: string
  type: 'mappings'
  attributes: { externalSite: string, externalId: string }
  relationships?: { item?: { data?: { id: string, type: string } | null } | null } | null
}

interface KitsuDocument<T> {
  data: T
  included?: (KitsuMedia | KitsuMapping)[]
}

const MEDIA_FIELDS: Record<KitsuKind, string> = {
  anime: 'canonicalTitle,titles,abbreviatedTitles,startDate,subtype,status,synopsis,nsfw,ageRating,episodeCount,posterImage,mappings',
  manga: 'canonicalTitle,titles,abbreviatedTitles,startDate,subtype,status,synopsis,ageRating,chapterCount,volumeCount,posterImage,mappings',
}

const SUBTYPES: Record<string, string> = {
  TV: 'TV', movie: 'Movie', OVA: 'OVA', ONA: 'ONA', special: 'Special', music: 'Music',
  manga: 'Manga', oneshot: 'One shot', manhwa: 'Manhwa', manhua: 'Manhua', novel: 'Novel', oel: 'OEL', doujin: 'Doujinshi',
}

const STATUSES: Record<string, string> = {
  finished: 'Finished', current: 'Releasing', upcoming: 'Not yet released', tba: 'Not yet released', unreleased: 'Not yet released',
}

/**
 * Catégorie d'une œuvre de Kitsu, ou null quand aucune tierlist ne la prend (clips musicaux, BD
 * occidentales, doujinshi).
 */
export function kitsuCategory(media: KitsuMedia): Category | null {
  const subtype = media.attributes.subtype ?? ''
  if (media.type === 'anime') return subtype === 'music' ? null : 'anime'
  if (subtype === 'manga' || subtype === 'oneshot') return 'manga'
  if (subtype === 'manhwa' || subtype === 'manhua') return 'manhwa'
  if (subtype === 'novel') return 'novel'
  return null
}

export function kitsuUncoveredReason(media: KitsuMedia): UncoveredReason | null {
  if (kitsuCategory(media)) return null
  const subtype = media.attributes.subtype
  return media.type === 'anime' ? 'music' : subtype === 'doujin' ? 'doujinshi' : 'region'
}

const EXTERNAL_SITES: Record<string, ExternalRef['provider']> = {
  'myanimelist/anime': 'mal',
  'myanimelist/manga': 'mal',
  'anilist/anime': 'anilist',
  'anilist/manga': 'anilist',
}

/** Identifiants MAL et AniList d'une œuvre, d'après les correspondances jointes à la réponse. */
export function kitsuCrossRefs(media: KitsuMedia, included: KitsuDocument<unknown>['included'] = []): ExternalRef[] {
  const ids = new Set((media.relationships?.mappings?.data ?? []).map(link => link.id))
  const refs: ExternalRef[] = []
  for (const resource of included) {
    if (resource.type !== 'mappings' || !ids.has(resource.id)) continue
    const provider = EXTERNAL_SITES[resource.attributes.externalSite]
    if (provider && /^\d+$/.test(resource.attributes.externalId) && !refs.some(ref => ref.provider === provider)) {
      refs.push({ provider, id: resource.attributes.externalId })
    }
  }
  return refs
}

function kitsuDetails(media: KitsuMedia, crossRefs: ExternalRef[] = []): MediaDetails {
  const a = media.attributes
  return {
    description: plainText(a.synopsis) || undefined,
    genres: [],
    crossRefs,
    facts: workFacts(STATUSES[a.status ?? ''], { episodes: a.episodeCount, volumes: a.volumeCount, chapters: a.chapterCount }),
  }
}

function titlesOf(media: KitsuMedia): string[] {
  const a = media.attributes
  const all = [a.canonicalTitle, ...Object.values(a.titles ?? {}), ...(a.abbreviatedTitles ?? [])]
  return [...new Set(all.filter((title): title is string => !!title && title.trim() !== ''))]
}

export function kitsuToResult(media: KitsuMedia, category: Category, included: KitsuDocument<unknown>['included'] = []): SearchResult {
  const a = media.attributes
  const titles = a.titles ?? {}
  const english = titles.en ?? titles.en_us ?? undefined
  const romaji = titles.en_jp ?? titles.en_kr ?? titles.en_cn ?? undefined
  const native = titles.ja_jp ?? titles.ko_kr ?? titles.zh_cn ?? titles.zh_tw ?? undefined
  const fallback = english ?? a.canonicalTitle ?? romaji ?? native ?? `Kitsu #${media.id}`
  const crossRefs = kitsuCrossRefs(media, included)
  const year = Number(a.startDate?.slice(0, 4))
  return {
    ref: { provider: 'kitsu', id: media.id },
    crossRefs,
    category,
    title: { english: english || undefined, romaji: romaji || undefined, native: native || undefined, fallback },
    coverUrl: a.posterImage?.small ?? a.posterImage?.medium ?? '',
    format: SUBTYPES[a.subtype ?? ''] ?? a.subtype ?? undefined,
    year: Number.isInteger(year) && year > 1800 ? year : undefined,
    isAdult: !!a.nsfw || a.ageRating === 'R18',
    altTitles: titlesOf(media).filter(title => title !== fallback),
    details: kitsuDetails(media, crossRefs),
  }
}

async function kitsuRequest<T>(path: string, params: Record<string, string>, signal?: AbortSignal): Promise<KitsuDocument<T>> {
  const url = `${KITSU_API}/${path}?${new URLSearchParams(params)}`
  let response: Response
  try {
    response = await fetch(url, { headers: { Accept: 'application/vnd.api+json' }, signal })
  }
  catch (error) {
    if (signal?.aborted) throw error
    throw new SourceError('Kitsu is unreachable', 0)
  }
  if (response.status === 429) throw new SourceError('Kitsu is busy', 429, Number(response.headers.get('retry-after')) || 60)
  if (!response.ok) throw new SourceError(`Kitsu answered ${response.status}`, response.status)
  return await response.json() as KitsuDocument<T>
}

const kindOf = (category: Category): KitsuKind => category === 'anime' ? 'anime' : 'manga'

/** Œuvres d'une catégorie qui répondent à `search`, la meilleure d'abord (classement de Kitsu). */
export async function searchKitsu(category: Category, search: string, signal?: AbortSignal): Promise<SearchResult[]> {
  const kind = kindOf(category)
  const document = await kitsuRequest<KitsuMedia[]>(kind, {
    'filter[text]': search,
    'page[limit]': String(PER_PAGE),
    'include': 'mappings',
    [`fields[${kind}]`]: MEDIA_FIELDS[kind],
    'fields[mappings]': 'externalSite,externalId',
  }, signal)
  return document.data
    .filter(media => kitsuCategory(media) === category)
    .map(media => kitsuToResult(media, category, document.included))
}

export async function kitsuMediaDetails(category: Category, id: string, signal?: AbortSignal): Promise<MediaDetails> {
  const kind = kindOf(category)
  const document = await kitsuRequest<KitsuMedia>(`${kind}/${encodeURIComponent(id)}`, {
    'include': 'mappings',
    [`fields[${kind}]`]: MEDIA_FIELDS[kind],
    'fields[mappings]': 'externalSite,externalId',
  }, signal)
  return kitsuDetails(document.data, kitsuCrossRefs(document.data, document.included))
}

/**
 * Œuvres de Kitsu par identifiant MyAnimeList, 20 par requête : c'est ainsi qu'un import trouve les
 * œuvres d'un export MAL qu'AniList n'a pas. Les identifiants inconnus de Kitsu sont absents du
 * résultat.
 */
export async function kitsuByMalIds(kind: KitsuKind, malIds: string[], signal?: AbortSignal): Promise<Map<string, KitsuMedia & { included: KitsuDocument<unknown>['included'] }>> {
  const found = new Map<string, KitsuMedia & { included: KitsuDocument<unknown>['included'] }>()
  for (let start = 0; start < malIds.length; start += MAX_PAGE) {
    const ids = malIds.slice(start, start + MAX_PAGE)
    const document = await kitsuRequest<KitsuMapping[]>('mappings', {
      'filter[externalSite]': `myanimelist/${kind}`,
      'filter[externalId]': ids.join(','),
      'page[limit]': String(MAX_PAGE),
      'include': 'item',
      'fields[mappings]': 'externalSite,externalId,item',
      [`fields[${kind}]`]: MEDIA_FIELDS[kind].replace(',mappings', ''),
    }, signal)
    const items = new Map((document.included ?? []).filter(resource => resource.type === kind).map(resource => [resource.id, resource as KitsuMedia]))
    for (const mapping of document.data) {
      const item = items.get(mapping.relationships?.item?.data?.id ?? '')
      if (!item) continue
      // La correspondance donne elle-même l'identifiant MAL ; celui d'AniList est inconnu ici.
      const withMal: KitsuMedia & { included: KitsuDocument<unknown>['included'] } = {
        ...item,
        relationships: { mappings: { data: [{ id: mapping.id }] } },
        included: [mapping],
      }
      found.set(mapping.attributes.externalId, withMal)
    }
  }
  return found
}
