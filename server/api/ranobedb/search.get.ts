import type { SearchResult } from '#shared/types/search'

const SEARCH_LIMIT = 10

const searchSeries = defineCachedFunction(async (q: string): Promise<SearchResult[]> => {
  const url = new URL(`${RANOBEDB_API}/series`)
  url.searchParams.set('q', q)
  url.searchParams.set('limit', String(SEARCH_LIMIT))
  const data = await upstreamJson(url.href) as { series?: RdSeries[] }
  return (data.series ?? []).map(series => rdToResult(series))
}, { name: 'ranobedb-search', maxAge: 60 * 60, getKey: (q: string) => q.toLowerCase() })

/** Light novel series on RanobeDB matching `q` (RanobeDB does not send CORS headers, hence this route). */
export default defineEventHandler(event => searchSeries(searchTerm(event)))
