import type { SearchResult } from '#shared/types/search'
import type { Category } from '#shared/types/tierlist'
import { SOURCES, sourcesFor, type SearchSource } from '#shared/utils/sources'
import { mergeResults } from '~/utils/search/merge'
import { sourceErrorMessage } from '~/utils/search/request'
import { searchSource } from '~/utils/search/sources'

/**
 * Dernières réponses par source, communes à tous les champs de recherche : AniList accepte peu de
 * requêtes par minute.
 */
const cache = new Map<string, SearchResult[]>()
const CACHE_SIZE = 100

function remember(key: string, results: SearchResult[]) {
  cache.delete(key)
  cache.set(key, results)
  if (cache.size > CACHE_SIZE) cache.delete(cache.keys().next().value!)
}

function normalizeTerms(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ')
}

/** Interroge toutes les sources d'une catégorie pendant la frappe et fusionne les réponses sans doublon. */
export function useWorkSearch(category: MaybeRefOrGetter<Category>) {
  const terms = ref('')
  const results = shallowRef<SearchResult[]>([])
  /** Termes auxquels répondent les résultats affichés, '' quand rien n'a été cherché. */
  const searchedTerms = ref('')
  const pendingSources = ref<SearchSource[]>([])
  const errors = ref<string[]>([])
  const loading = computed(() => pendingSources.value.length > 0)
  let controller: AbortController | undefined

  async function run(raw = terms.value) {
    const query = normalizeTerms(raw)
    const cat = toValue(category)
    controller?.abort()
    if (query.length < 2) {
      results.value = []
      searchedTerms.value = ''
      errors.value = []
      pendingSources.value = []
      return
    }
    const current = new AbortController()
    controller = current
    const sources = sourcesFor(cat)
    const bySource: SearchResult[][] = sources.map(() => [])
    const failures: string[] = []
    let answered = 0
    pendingSources.value = [...sources]

    await Promise.all(sources.map(async (source, index) => {
      const key = `${source}|${cat}|${query.toLowerCase()}`
      try {
        let hits = cache.get(key)
        if (!hits) {
          hits = await searchSource(source, cat, query, current.signal)
          remember(key, hits)
        }
        if (current.signal.aborted) return
        bySource[index] = hits
        answered++
        results.value = mergeResults(bySource, query)
        searchedTerms.value = query
      }
      catch (error) {
        if (current.signal.aborted) return
        failures.push(sourceErrorMessage(SOURCES[source].name, error))
      }
      finally {
        if (!current.signal.aborted) {
          pendingSources.value = pendingSources.value.filter(pending => pending !== source)
          errors.value = [...failures]
        }
      }
    }))
    if (!current.signal.aborted && answered === 0) {
      results.value = []
      searchedTerms.value = query
    }
  }

  const debouncedRun = useDebounceFn(run, 350)
  watch(terms, value => void debouncedRun(value))
  watch(() => toValue(category), () => void run())

  function clear() {
    terms.value = ''
    void run('')
  }

  onScopeDispose(() => controller?.abort())

  return { terms, results, searchedTerms, pendingSources, errors, loading, run, clear }
}
