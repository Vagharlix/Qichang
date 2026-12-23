/**
 * Details of a work (summary, genres…) for the preview panel. They are not part of the list
 * (it stays small and works offline): they are fetched on demand and cached in IndexedDB.
 */
import type { MediaDetails } from '#shared/types/search'
import type { Category, ExternalRef } from '#shared/types/tierlist'
import { useDb } from './db'
import { aniListMediaDetails, SourceError } from './search/anilist'
import { kitsuMediaDetails } from './search/kitsu'

const DETAILS_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000
const PRUNE_AFTER_MS = 30 * 24 * 60 * 60 * 1000

function detailsKey(ref: ExternalRef): string {
  return `${ref.provider}:${ref.id}`
}

/** Call one of our server routes, turning its errors into `SourceError`s. */
export async function fetchRoute<T>(path: string, query: Record<string, string> = {}, signal?: AbortSignal): Promise<T> {
  try {
    return await $fetch<T>(path, { query, signal, retry: 0 })
  }
  catch (error) {
    if (signal?.aborted) throw error
    const status = (error as { statusCode?: number }).statusCode ?? 0
    const retryAfter = (error as { data?: { data?: { retryAfter?: number } } }).data?.data?.retryAfter
    throw new SourceError(status === 503 || status === 429 ? 'Busy' : `Error ${status || 'network'}`, status, retryAfter)
  }
}

/**
 * Fetch the details of a work from its source, or null when the source has none to give. Kitsu
 * numbers anime and manga separately, hence the category.
 */
async function fetchDetails(ref: ExternalRef, category: Category, signal?: AbortSignal): Promise<MediaDetails | null> {
  switch (ref.provider) {
    case 'anilist':
      return aniListMediaDetails(ref.id, signal)
    case 'kitsu':
      return kitsuMediaDetails(category, ref.id, signal)
    case 'ranobedb':
      return fetchRoute<MediaDetails>(`/api/ranobedb/series/${encodeURIComponent(ref.id)}`, {}, signal)
    case 'mangaupdates':
      return fetchRoute<MediaDetails>(`/api/mangaupdates/series/${encodeURIComponent(ref.id)}`, {}, signal)
    default:
      return null
  }
}

export async function rememberDetails(ref: ExternalRef, details: MediaDetails): Promise<void> {
  try {
    await useDb().details.put({ key: detailsKey(ref), details: JSON.parse(JSON.stringify(details)), fetchedAt: Date.now() })
  }
  catch (error) {
    console.warn('Could not cache details', error)
  }
}

/** Details from the cache when recent enough, otherwise from the source (then cached). */
export async function loadDetails(ref: ExternalRef, category: Category, signal?: AbortSignal): Promise<MediaDetails | null> {
  const cached = await useDb().details.get(detailsKey(ref)).catch(() => undefined)
  if (cached && Date.now() - cached.fetchedAt < DETAILS_MAX_AGE_MS) return cached.details
  try {
    const details = await fetchDetails(ref, category, signal)
    if (details) await rememberDetails(ref, details)
    return details
  }
  catch (error) {
    // An old copy is better than nothing when the source is down or busy.
    if (cached && !signal?.aborted) return cached.details
    throw error
  }
}

/** Forget details nobody looked at for a month. */
export async function pruneDetails(now = Date.now()): Promise<void> {
  try {
    await useDb().details.where('fetchedAt').below(now - PRUNE_AFTER_MS).delete()
  }
  catch {
    // Best effort.
  }
}
