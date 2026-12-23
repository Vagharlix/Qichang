import { liveQuery } from 'dexie'
import { useDb } from '~/utils/db'
import { summarizeList, type ListSummary } from '~/utils/library'

/** Résumés à jour des listes enregistrées, les dernières modifiées d'abord. */
export function useLibrary() {
  const lists = ref<ListSummary[] | null>(null)
  const error = ref<Error | null>(null)

  const subscription = liveQuery(() => useDb().lists.orderBy('updatedAt').reverse().toArray()).subscribe({
    next: (all) => {
      lists.value = all.map(summarizeList)
      error.value = null
    },
    error: (cause: unknown) => {
      error.value = cause instanceof Error ? cause : new Error(String(cause))
    },
  })
  onScopeDispose(() => subscription.unsubscribe())

  return { lists, error }
}
