/**
 * Opérations pures sur une TierList. Elles modifient la liste sur place, pour marcher pareil sur un
 * objet simple (tests unitaires) et sur l'état réactif du store Pinia.
 */
import type { Category, MediaSummary, Tier, TierItem, TierList, TitleLanguage } from '#shared/types/tierlist'
import { newId } from './ids'
import { sameWork, workKeys } from './search/merge'
import { DEFAULT_SETTINGS, DEFAULT_TIERS, nextTierColor, type TierPreset } from './tierPresets'

/** `null` désigne la réserve (œuvres non classées). */
export type ContainerId = string | null

export interface ItemLocation {
  container: ContainerId
  index: number
}

export function createTierList(category: Category, title = 'My tierlist', now = new Date()): TierList {
  const iso = now.toISOString()
  return {
    schemaVersion: 1,
    id: newId(),
    title,
    category,
    tiers: DEFAULT_TIERS.map(preset => ({ id: newId(), label: preset.label, color: preset.color, itemIds: [] })),
    unrankedItemIds: [],
    items: {},
    settings: { ...DEFAULT_SETTINGS },
    createdAt: iso,
    updatedAt: iso,
  }
}

/** Le tableau d'identifiants d'un tier ou de la réserve. */
export function containerItems(list: TierList, container: ContainerId): string[] | undefined {
  if (container === null) return list.unrankedItemIds
  return list.tiers.find(tier => tier.id === container)?.itemIds
}

/** Les tiers de haut en bas, puis la réserve. */
export function containerOrder(list: TierList): ContainerId[] {
  return [...list.tiers.map(tier => tier.id), null]
}

export function locateItem(list: TierList, itemId: string): ItemLocation | null {
  for (const tier of list.tiers) {
    const index = tier.itemIds.indexOf(itemId)
    if (index !== -1) return { container: tier.id, index }
  }
  const index = list.unrankedItemIds.indexOf(itemId)
  return index === -1 ? null : { container: null, index }
}

/**
 * Déplace un élément vers `container`. `index` est sa position finale, ramenée dans les bornes ;
 * sans `index`, l'élément va à la fin.
 */
export function moveItem(list: TierList, itemId: string, container: ContainerId, index?: number): boolean {
  const from = locateItem(list, itemId)
  const target = containerItems(list, container)
  if (!from || !target) return false
  containerItems(list, from.container)!.splice(from.index, 1)
  const position = index === undefined ? target.length : Math.max(0, Math.min(index, target.length))
  target.splice(position, 0, itemId)
  return true
}

/**
 * Déplace un élément d'un cran vers le haut ou le bas dans [tiers..., réserve], à la même position
 * si possible.
 */
export function moveItemVertically(list: TierList, itemId: string, delta: -1 | 1): boolean {
  const from = locateItem(list, itemId)
  if (!from) return false
  const order = containerOrder(list)
  const next = order.indexOf(from.container) + delta
  if (next < 0 || next >= order.length) return false
  return moveItem(list, itemId, order[next]!, from.index)
}

/** Échange un élément avec son voisin de gauche (-1) ou de droite (+1). */
export function moveItemHorizontally(list: TierList, itemId: string, delta: -1 | 1): boolean {
  const from = locateItem(list, itemId)
  if (!from) return false
  const ids = containerItems(list, from.container)!
  const to = from.index + delta
  if (to < 0 || to >= ids.length) return false
  ids.splice(from.index, 1)
  ids.splice(to, 0, itemId)
  return true
}

export function removeItem(list: TierList, itemId: string): boolean {
  const from = locateItem(list, itemId)
  if (from) containerItems(list, from.container)!.splice(from.index, 1)
  const existed = itemId in list.items
  // `items` est un objet simple exprès : la liste est enregistrée et exportée en JSON.
  // eslint-disable-next-line @typescript-eslint/no-dynamic-delete
  delete list.items[itemId]
  return existed || from !== null
}

export function addTier(list: TierList, preset?: Partial<TierPreset>, index = list.tiers.length): Tier {
  const tier: Tier = {
    id: newId(),
    label: preset?.label ?? 'New',
    color: preset?.color ?? nextTierColor(list.tiers.at(-1)?.color),
    itemIds: [],
  }
  list.tiers.splice(Math.max(0, Math.min(index, list.tiers.length)), 0, tier)
  return tier
}

/** Retire un tier ; ses œuvres retournent à la fin de la réserve, dans l'ordre. */
export function removeTier(list: TierList, tierId: string): boolean {
  const index = list.tiers.findIndex(tier => tier.id === tierId)
  if (index === -1) return false
  const [tier] = list.tiers.splice(index, 1)
  list.unrankedItemIds.push(...tier!.itemIds)
  return true
}

export function moveTier(list: TierList, tierId: string, delta: -1 | 1): boolean {
  const index = list.tiers.findIndex(tier => tier.id === tierId)
  const to = index + delta
  if (index === -1 || to < 0 || to >= list.tiers.length) return false
  const [tier] = list.tiers.splice(index, 1)
  list.tiers.splice(to, 0, tier!)
  return true
}

/**
 * Range les tiers dans l'ordre de `tierIds` (un tier glissé). Les identifiants inconnus sont
 * ignorés et les tiers absents de `tierIds` gardent leur ordre, à la fin : aucun tier n'est jamais
 * perdu.
 */
export function reorderTiers(list: TierList, tierIds: string[]): void {
  const byId = new Map(list.tiers.map(tier => [tier.id, tier]))
  const ordered = [...new Set(tierIds)].flatMap(id => byId.get(id) ?? [])
  const rest = list.tiers.filter(tier => !ordered.includes(tier))
  list.tiers.splice(0, list.tiers.length, ...ordered, ...rest)
}

/**
 * L'élément de la liste qui est la même œuvre que `media` (décision 0004 : pas de doublon) : par
 * identifiant commun d'abord, puis par titre et année pour les œuvres venues de sources
 * différentes.
 */
export function findDuplicateItem(list: TierList, media: MediaSummary & { altTitles?: string[] }): TierItem | undefined {
  const keys = new Set(workKeys(media))
  const items = Object.values(list.items)
  return items.find(item => workKeys(item.media).some(key => keys.has(key)))
    ?? items.find(item => sameWork(item.media, media))
}

export type AddMediaResult =
  | { status: 'added', item: TierItem }
  | { status: 'duplicate', item: TierItem }
  | { status: 'wrong-category' }

/** Ajoute une œuvre à la réserve, sauf si elle est déjà dans la liste ou d'une autre catégorie. */
export function addMedia(list: TierList, media: MediaSummary): AddMediaResult {
  if (media.category !== list.category) return { status: 'wrong-category' }
  const existing = findDuplicateItem(list, media)
  if (existing) return { status: 'duplicate', item: existing }
  const item: TierItem = { id: newId(), media }
  list.items[item.id] = item
  list.unrankedItemIds.push(item.id)
  return { status: 'added', item }
}

export function displayTitle(media: MediaSummary, language: TitleLanguage): string {
  const { title } = media
  const preferred = language === 'english'
    ? [title.english, title.romaji]
    : language === 'romaji'
      ? [title.romaji, title.english]
      : [title.native, title.romaji]
  return preferred.find(Boolean) ?? title.fallback
}
