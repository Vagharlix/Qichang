/** Une source qui refuse une requête ou n'y répond pas ; `retryAfter` en secondes quand elle le dit. */
export class SourceError extends Error {
  constructor(message: string, readonly status: number, readonly retryAfter?: number) {
    super(message)
    this.name = 'SourceError'
  }
}

/** Appelle une route de notre serveur ; ses erreurs deviennent des `SourceError`. */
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

/** Raison courte et lisible de l'échec d'une source. */
export function sourceErrorMessage(name: string, error: unknown): string {
  if (error instanceof SourceError) {
    if (error.status === 429 || error.status === 503) {
      return error.retryAfter
        ? `${name} is busy, try again in ${error.retryAfter} s.`
        : `${name} is busy, try again in a moment.`
    }
    if (error.status === 0) return `${name} could not be reached.`
  }
  return `${name} did not answer.`
}
