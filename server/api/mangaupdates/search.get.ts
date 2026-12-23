import type { SearchResult } from '#shared/types/search'
import { getQuery } from 'h3'

const SEARCH_LIMIT = 10

const searchSeries = defineCachedFunction(async (category: MuSearchCategory, q: string): Promise<SearchResult[]> => {
  const data = await upstreamJson(`${MU_API}/series/search`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ search: q, type: MU_TYPES[category], perpage: SEARCH_LIMIT }),
  }) as MuSearchResponse
  return (data.results ?? [])
    .filter(hit => muCategory(hit.record.type))
    .map(hit => muToResult(hit.record, hit.hit_title))
}, { name: 'mu-search', maxAge: 60 * 60, getKey: (category: MuSearchCategory, q: string) => `${category}:${q.toLowerCase()}` })

/**
 * Séries de MangaUpdates qui répondent à `q`, d'une catégorie (`?category=manga|manhwa|novel|any`,
 * les romans par défaut). MangaUpdates n'envoie pas d'en-têtes CORS, d'où cette route.
 */
export default defineEventHandler((event) => {
  const raw = getQuery(event).category
  const category: MuSearchCategory = typeof raw === 'string' && Object.hasOwn(MU_TYPES, raw) ? raw as MuSearchCategory : 'novel'
  return searchSeries(category, searchTerm(event))
})
