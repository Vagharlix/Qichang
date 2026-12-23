import type { SearchResult } from '#shared/types/search'

const SEARCH_LIMIT = 10

const searchSeries = defineCachedFunction(async (q: string): Promise<SearchResult[]> => {
  const url = new URL(`${RANOBEDB_API}/series`)
  url.searchParams.set('q', q)
  url.searchParams.set('limit', String(SEARCH_LIMIT))
  const data = await upstreamJson(url.href) as { series?: RdSeries[] }
  return (data.series ?? []).map(series => rdToResult(series))
}, { name: 'ranobedb-search', maxAge: 60 * 60, getKey: (q: string) => q.toLowerCase() })

/**
 * Séries de light novels de RanobeDB qui répondent à `q` (RanobeDB n'envoie pas d'en-têtes CORS,
 * d'où cette route).
 */
export default defineEventHandler(event => searchSeries(searchTerm(event)))
