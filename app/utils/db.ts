/**
 * Stockage du navigateur (IndexedDB, avec Dexie). Il n'y a pas de compte : les listes d'un visiteur
 * n'existent que dans son navigateur, donc l'export (JSON) est la façon de les sauvegarder ou de
 * les déplacer.
 */
import Dexie, { type EntityTable } from 'dexie'
import type { MediaDetails } from '#shared/types/search'
import type { TierList } from '#shared/types/tierlist'

/** Fiches d'œuvres (résumé…) gardées après leur affichage dans l'aperçu. */
export interface StoredDetails {
  /** `${provider}:${id}` */
  key: string
  details: MediaDetails
  /** Millisecondes depuis 1970 */
  fetchedAt: number
}

export class TierMakerDb extends Dexie {
  lists!: EntityTable<TierList, 'id'>
  details!: EntityTable<StoredDetails, 'key'>

  constructor(name = 'tiermaker') {
    super(name)
    this.version(1).stores({
      lists: 'id, updatedAt, category',
      details: 'key, fetchedAt',
    })
  }
}

let instance: TierMakerDb | undefined

/** La base du site, ouverte à la première utilisation (navigateur seulement). */
export function useDb(): TierMakerDb {
  instance ??= new TierMakerDb()
  return instance
}

/** Copie simple d'une liste (parfois réactive) : IndexedDB ne sait pas enregistrer les proxys de Vue. */
export function plainList(list: TierList): TierList {
  return JSON.parse(JSON.stringify(list)) as TierList
}

/** Demande au navigateur de ne pas effacer nos données quand la place manque. Sans garantie ni message. */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (!navigator.storage?.persist) return false
    if (await navigator.storage.persisted()) return true
    return await navigator.storage.persist()
  }
  catch {
    return false
  }
}
