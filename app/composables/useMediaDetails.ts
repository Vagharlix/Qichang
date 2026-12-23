import type { MediaDetails } from '#shared/types/search'
import type { Category, ExternalRef } from '#shared/types/tierlist'
import { SOURCES } from '#shared/utils/sources'
import { loadDetails } from '~/utils/details'
import { sourceErrorMessage } from '~/utils/search/request'

/** Fiche de l'œuvre affichée dans l'aperçu : donnée avec le résultat, prise dans le cache ou demandée. */
export function useMediaDetails(source: MaybeRefOrGetter<{ ref: ExternalRef, category: Category, details?: MediaDetails } | null | undefined>) {
  const details = shallowRef<MediaDetails | null>(null)
  const loading = ref(false)
  const error = ref<string | null>(null)
  let controller: AbortController | undefined

  watch(() => toValue(source), async (media) => {
    controller?.abort()
    error.value = null
    details.value = media?.details ?? null
    if (!media || media.details) {
      loading.value = false
      return
    }
    const current = new AbortController()
    controller = current
    loading.value = true
    try {
      const loaded = await loadDetails(media.ref, media.category, current.signal)
      if (!current.signal.aborted) details.value = loaded
    }
    catch (cause) {
      if (!current.signal.aborted) error.value = sourceErrorMessage(SOURCES[media.ref.provider].name, cause)
    }
    finally {
      if (!current.signal.aborted) loading.value = false
    }
  }, { immediate: true })

  onScopeDispose(() => controller?.abort())

  return { details, loading, error }
}
