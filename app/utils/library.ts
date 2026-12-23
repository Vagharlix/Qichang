/** Opérations sur l'ensemble des listes enregistrées. */
import type { Category, TierList } from '#shared/types/tierlist'
import { parseTierList } from '#shared/schemas/tierlist'
import { plainList, requestPersistentStorage, type TierMakerDb } from './db'
import { newId } from './ids'
import { SAMPLE_NOVELS } from './sampleData'
import { addMedia, createTierList } from './tierlistOps'
import { CATEGORY_LABELS } from './tierPresets'

export interface ListSummary {
  id: string
  title: string
  category: Category
  itemCount: number
  rankedCount: number
  updatedAt: string
  /** Jusqu'à cinq couvertures, meilleurs tiers d'abord, pour la carte de la bibliothèque. */
  covers: string[]
  tierColors: string[]
}

export function summarizeList(list: TierList): ListSummary {
  const ranked = list.tiers.flatMap(tier => tier.itemIds)
  const preview = [...ranked, ...list.unrankedItemIds].slice(0, 5)
  return {
    id: list.id,
    title: list.title,
    category: list.category,
    itemCount: Object.keys(list.items).length,
    rankedCount: ranked.length,
    updatedAt: list.updatedAt,
    covers: preview.map(id => list.items[id]?.media.coverUrl ?? '').filter(Boolean),
    tierColors: list.tiers.map(tier => tier.color),
  }
}

export async function createList(db: TierMakerDb, category: Category, title?: string): Promise<TierList> {
  const list = createTierList(category, title?.trim() || `My ${CATEGORY_LABELS[category].split(' / ')[0]!.toLowerCase()} tierlist`)
  await db.lists.add(plainList(list))
  void requestPersistentStorage()
  return list
}

export async function createSampleList(db: TierMakerDb): Promise<TierList> {
  const list = createTierList('novel', 'Light novels (sample)')
  for (const media of SAMPLE_NOVELS) addMedia(list, media)
  await db.lists.add(plainList(list))
  return list
}

export async function duplicateList(db: TierMakerDb, id: string): Promise<TierList | undefined> {
  const source = await db.lists.get(id)
  if (!source) return undefined
  const now = new Date().toISOString()
  const copy: TierList = { ...plainList(source), id: newId(), title: `${source.title} (copy)`.slice(0, 200), createdAt: now, updatedAt: now }
  await db.lists.add(copy)
  return copy
}

export async function renameList(db: TierMakerDb, id: string, title: string): Promise<void> {
  await db.lists.update(id, { title: title.trim().slice(0, 200) || 'Untitled', updatedAt: new Date().toISOString() })
}

export async function deleteList(db: TierMakerDb, id: string): Promise<void> {
  await db.lists.delete(id)
}

export type ImportListResult = { ok: true, list: TierList, repaired: string[] } | { ok: false, error: string }

/**
 * Enregistre une liste lue dans un fichier JSON. Elle reçoit toujours un nouvel identifiant : rien
 * n'est écrasé.
 */
export async function importList(db: TierMakerDb, data: unknown): Promise<ImportListResult> {
  const parsed = parseTierList(data)
  if (!parsed.ok) return parsed
  const list: TierList = { ...parsed.list, id: newId(), updatedAt: new Date().toISOString() }
  await db.lists.add(list)
  void requestPersistentStorage()
  return { ok: true, list, repaired: parsed.repaired }
}
