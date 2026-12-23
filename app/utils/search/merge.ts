import type { SearchResult } from '#shared/types/search'
import type { ExternalRef, MediaSummary } from '#shared/types/tierlist'
import { isSearchSource, refKey } from '#shared/utils/sources'
import { normalizeTitle } from '#shared/utils/text'

/** A work as known to a list item or a search result; `altTitles` only exist on the latter. */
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
 * Whether two descriptions are the same work. Shared ids decide first: one id in common means
 * yes, two different ids on the same source mean no (except for works added by hand). Otherwise the works must share a title
 * (normalised) and start within a few years of each other; very short titles need close years.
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
    // Works added by hand get random ids: two of them can still be the same work.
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

/** Fold `other` (a lower-priority description of the same work) into `target`. */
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

/** How well a result matches the search terms: 0 exact title, 1 title starts with them, 2 other. */
function matchRank(result: SearchResult, terms: string): number {
  const query = normalizeTitle(terms)
  if (!query) return 2
  const titles = titlesOf(result)
  if (titles.has(query)) return 0
  return [...titles].some(title => title.startsWith(query)) ? 1 : 2
}

/** Whether every word of the terms appears in one of the titles (typos aside, a loose match). */
function matchesTerms(result: SearchResult, terms: string): boolean {
  const words = terms.split(/\s+/).map(word => normalizeTitle(word)).filter(Boolean)
  const titles = [...titlesOf(result)]
  return words.every(word => titles.some(title => title.includes(word)))
}

/** Number of our search sources that know the work: the main entry of a series tends to be on all. */
function sourceCount(result: SearchResult): number {
  return refsOf(result).filter(ref => isSearchSource(ref.provider)).length
}

/**
 * Merge the results of several sources into one list without duplicates (decision Q12).
 * `bySource` is in priority order. The secondary sources search loosely, so their results that
 * add a work are kept only when they contain the search terms. Exact title matches come first,
 * then works known to several sources; otherwise each source keeps its own ranking.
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

/** The part of a search result stored in a list item. */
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
 * Lookup of the works already in a list, for checking many search results at once: same answer
 * as `sameWork` against each of them, without comparing every pair.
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
 * The one candidate whose title is exactly `title` (normalised), leaving out works already
 * known (`known`): how an import places a MyAnimeList work that no source finds by its id. Null
 * when none or several match, rather than guess.
 */
export function exactTitleMatch<T extends Work>(title: string, candidates: T[], known: Work[] = []): T | null {
  const wanted = normalizeTitle(title)
  if (!wanted) return null
  const matches = candidates.filter(candidate =>
    titlesOf(candidate).has(wanted) && !known.some(work => sameWork(work, candidate)))
  return matches.length === 1 ? matches[0]! : null
}
