import type { SearchResult } from '#shared/types/search'
import type { ExternalRef, MediaSummary } from '#shared/types/tierlist'
import { isSearchSource, refKey } from '#shared/utils/sources'
import { normalizeTitle } from '#shared/utils/text'

/**
 * Une œuvre vue par un élément de liste ou un résultat de recherche ; `altTitles` n'existe que sur
 * le second.
 */
type Work = MediaSummary & { altTitles?: string[] }

const MAX_YEAR_GAP = 3

function refsOf(work: Work): ExternalRef[] {
  return [work.ref, ...work.crossRefs]
}

/** Toutes les clés d'une œuvre : la sienne et celles qu'elle a chez les autres sources. */
export function workKeys(work: MediaSummary): string[] {
  return refsOf(work).map(ref => refKey(ref))
}

function titlesOf(work: Work): Set<string> {
  const { title } = work
  return new Set(
    [title.romaji, title.english, title.native, title.fallback, ...(work.altTitles ?? [])]
      .filter((value): value is string => !!value)
      .map(value => normalizeTitle(value))
      .filter(value => value.length >= 2),
  )
}

/**
 * Dit si deux descriptions sont la même œuvre. Les identifiants communs décident d'abord : un seul
 * en commun veut dire oui, deux différents chez la même source veulent dire non (sauf pour les
 * œuvres ajoutées à la main). Sinon, les œuvres doivent partager un titre (normalisé) et commencer
 * à quelques années d'écart au plus ; un titre très court demande des années proches.
 */
export function sameWork(a: Work, b: Work): boolean {
  if (a.category !== b.category) return false
  const idsA = new Map<string, Set<string>>()
  for (const ref of refsOf(a)) {
    const ids = idsA.get(ref.provider) ?? new Set()
    ids.add(ref.id)
    idsA.set(ref.provider, ids)
  }
  let conflict = false
  for (const ref of refsOf(b)) {
    const ids = idsA.get(ref.provider)
    if (!ids) continue
    if (ids.has(ref.id)) return true
    // Les œuvres ajoutées à la main ont un identifiant tiré au hasard : deux d'entre elles peuvent
    // être la même œuvre.
    if (ref.provider !== 'custom') conflict = true
  }
  if (conflict) return false

  const titlesA = titlesOf(a)
  const shared = [...titlesOf(b)].filter(title => titlesA.has(title))
  if (shared.length === 0) return false
  const gap = a.year !== undefined && b.year !== undefined ? Math.abs(a.year - b.year) : undefined
  if (gap !== undefined && gap > MAX_YEAR_GAP) return false
  const longest = Math.max(...shared.map(title => title.length))
  if (longest < 4) return gap !== undefined && gap <= 1
  return true
}

function addRefs(target: SearchResult, refs: ExternalRef[]) {
  for (const ref of refs) {
    if (refsOf(target).some(known => known.provider === ref.provider)) continue
    target.crossRefs.push({ ...ref })
  }
}

/** Fond `other` (description moins prioritaire de la même œuvre) dans `target`. */
function absorb(target: SearchResult, other: SearchResult) {
  addRefs(target, refsOf(other))
  target.altTitles = [...new Set([...target.altTitles, ...other.altTitles, other.title.fallback])]
  target.title.english ??= other.title.english
  target.title.romaji ??= other.title.romaji
  target.title.native ??= other.title.native
  target.coverUrl ||= other.coverUrl
  target.year ??= other.year
  target.countryOfOrigin ??= other.countryOfOrigin
  if (!target.details?.description && other.details?.description) {
    target.details = { ...(target.details ?? other.details), description: other.details.description }
  }
}

function clone(result: SearchResult): SearchResult {
  return {
    ...result,
    ref: { ...result.ref },
    crossRefs: result.crossRefs.map(ref => ({ ...ref })),
    title: { ...result.title },
    altTitles: [...result.altTitles],
  }
}

/**
 * À quel point un résultat répond aux termes cherchés : 0 titre exact, 1 titre qui commence par
 * eux, 2 autre.
 */
function matchRank(result: SearchResult, terms: string): number {
  const query = normalizeTitle(terms)
  if (!query) return 2
  const titles = titlesOf(result)
  if (titles.has(query)) return 0
  return [...titles].some(title => title.startsWith(query)) ? 1 : 2
}

/** Dit si chaque mot cherché apparaît dans un des titres (sinon, la réponse est trop large). */
function matchesTerms(result: SearchResult, terms: string): boolean {
  const words = terms.split(/\s+/).map(word => normalizeTitle(word)).filter(Boolean)
  const titles = [...titlesOf(result)]
  return words.every(word => titles.some(title => title.includes(word)))
}

/**
 * Nombre de nos sources de recherche qui connaissent l'œuvre : l'entrée principale d'une série est
 * souvent partout.
 */
function sourceCount(result: SearchResult): number {
  return refsOf(result).filter(ref => isSearchSource(ref.provider)).length
}

/**
 * Fusionne les résultats de plusieurs sources en une liste sans doublon (décision 0004). `bySource`
 * est par priorité. Les sources secondaires cherchent large : leurs résultats qui ajoutent une
 * œuvre ne sont gardés que s'ils contiennent les termes cherchés. Les titres exacts viennent
 * d'abord, puis les œuvres connues de plusieurs sources ; pour le reste, chaque source garde son
 * classement.
 */
export function mergeResults(bySource: SearchResult[][], terms = ''): SearchResult[] {
  const merged: SearchResult[] = []
  bySource.forEach((results, sourceIndex) => {
    for (const result of results) {
      const same = merged.find(known => sameWork(known, result))
      if (same) absorb(same, result)
      else if (sourceIndex === 0 || !terms || matchesTerms(result, terms)) merged.push(clone(result))
    }
  })
  return merged
    .map((result, index) => ({ result, index, rank: matchRank(result, terms), sources: sourceCount(result) }))
    .sort((a, b) => a.rank - b.rank || b.sources - a.sources || a.index - b.index)
    .map(entry => entry.result)
}

/** La partie d'un résultat de recherche gardée dans une liste. */
export function toMediaSummary(result: SearchResult): MediaSummary {
  const media: MediaSummary = {
    ref: { ...result.ref },
    crossRefs: result.crossRefs.map(ref => ({ ...ref })),
    category: result.category,
    title: { ...result.title },
    coverUrl: result.coverUrl,
    isAdult: result.isAdult,
  }
  if (result.coverColor) media.coverColor = result.coverColor
  if (result.format) media.format = result.format
  if (result.countryOfOrigin) media.countryOfOrigin = result.countryOfOrigin
  if (result.year !== undefined) media.year = result.year
  media.title = Object.fromEntries(Object.entries(media.title).filter(([, value]) => value !== undefined)) as MediaSummary['title']
  return media
}

/**
 * Index des œuvres déjà dans une liste, pour vérifier beaucoup de résultats d'un coup : même
 * réponse que `sameWork` contre chacune, sans comparer toutes les paires.
 */
export function createWorkIndex<T>(entries: T[], workOf: (entry: T) => Work) {
  const byKey = new Map<string, T>()
  const byTitle = new Map<string, T[]>()
  for (const entry of entries) {
    const work = workOf(entry)
    for (const key of workKeys(work)) byKey.set(key, entry)
    for (const title of titlesOf(work)) {
      const list = byTitle.get(title)
      if (list) list.push(entry)
      else byTitle.set(title, [entry])
    }
  }
  return {
    find(work: Work): T | undefined {
      for (const key of workKeys(work)) {
        const hit = byKey.get(key)
        if (hit) return hit
      }
      for (const title of titlesOf(work)) {
        const hit = byTitle.get(title)?.find(entry => sameWork(workOf(entry), work))
        if (hit) return hit
      }
      return undefined
    },
  }
}

/**
 * Le seul candidat dont le titre est exactement `title` (normalisé), sans compter les œuvres déjà
 * trouvées (`known`) : c'est ainsi qu'un import place une œuvre de MyAnimeList qu'aucune source ne
 * trouve par son identifiant. Null quand il n'y en a aucun ou plusieurs, plutôt que de deviner.
 */
export function exactTitleMatch<T extends Work>(title: string, candidates: T[], known: Work[] = []): T | null {
  const wanted = normalizeTitle(title)
  if (!wanted) return null
  const matches = candidates.filter(candidate =>
    titlesOf(candidate).has(wanted) && !known.some(work => sameWork(work, candidate)))
  return matches.length === 1 ? matches[0]! : null
}
