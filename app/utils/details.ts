/**
 * Fiche d'une œuvre (résumé, genres…) pour l'aperçu. Elle ne fait pas partie de la liste, qui reste
 * légère et s'ouvre hors ligne : elle est demandée au besoin et gardée dans IndexedDB.
 */
import type { MediaDetails } from '#shared/types/search'
import type { Category, ExternalRef } from '#shared/types/tierlist'
import { refKey } from '#shared/utils/sources'
import { useDb } from './db'
import { fetchDetails } from './search/sources'

const DETAILS_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000
const PRUNE_AFTER_MS = 30 * 24 * 60 * 60 * 1000

export async function rememberDetails(ref: ExternalRef, details: MediaDetails): Promise<void> {
  try {
    await useDb().details.put({ key: refKey(ref), details: JSON.parse(JSON.stringify(details)), fetchedAt: Date.now() })
  }
  catch (error) {
    console.warn('Could not cache details', error)
  }
}

/** La fiche du cache si elle est assez récente, sinon celle de la source (alors mise en cache). */
export async function loadDetails(ref: ExternalRef, category: Category, signal?: AbortSignal): Promise<MediaDetails | null> {
  const cached = await useDb().details.get(refKey(ref)).catch(() => undefined)
  if (cached && Date.now() - cached.fetchedAt < DETAILS_MAX_AGE_MS) return cached.details
  try {
    const details = await fetchDetails(ref, category, signal)
    if (details) await rememberDetails(ref, details)
    return details
  }
  catch (error) {
    // Une ancienne copie vaut mieux que rien quand la source est en panne ou occupée.
    if (cached && !signal?.aborted) return cached.details
    throw error
  }
}

/** Oublie les fiches que personne n'a regardées depuis un mois. */
export async function pruneDetails(now = Date.now()): Promise<void> {
  try {
    await useDb().details.where('fetchedAt').below(now - PRUNE_AFTER_MS).delete()
  }
  catch {
    // Sans garantie.
  }
}
