/**
 * Pure operations on a TierList. They mutate the list in place so that they work the same on a
 * plain object (unit tests) and on the reactive state of the Pinia store.
 */
import type { Category, MediaSummary, Tier, TierItem, TierList, TitleLanguage } from '#shared/types/tierlist'
import { newId } from './ids'
import { sameWork, workKeys } from './search/merge'
import { DEFAULT_SETTINGS, DEFAULT_TIERS, nextTierColor, type TierPreset } from './tierPresets'

/** `null` stands for the reserve (unranked items). */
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

/** The array of item ids held by a tier or by the reserve. */
export function containerItems(list: TierList, container: ContainerId): string[] | undefined {
  if (container === null) return list.unrankedItemIds
  return list.tiers.find(tier => tier.id === container)?.itemIds
}

/** Tiers top to bottom, then the reserve. */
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
 * Move an item to `container`. `index` is the item's final position; it is clamped, and an
 * omitted index appends the item at the end.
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

/** Move an item one step up or down through [tiers..., reserve], keeping its index if possible. */
export function moveItemVertically(list: TierList, itemId: string, delta: -1 | 1): boolean {
  const from = locateItem(list, itemId)
  if (!from) return false
  const order = containerOrder(list)
  const next = order.indexOf(from.container) + delta
  if (next < 0 || next >= order.length) return false
  return moveItem(list, itemId, order[next]!, from.index)
}

/** Swap an item with its left (-1) or right (+1) neighbour. */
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
  // `items` is a plain record on purpose: the list is saved and exported as JSON.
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

/** Remove a tier; its items go back to the end of the reserve, in order. */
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
 * Put the tiers in the order of `tierIds` (a drag of a tier). Unknown ids are ignored and tiers
 * missing from `tierIds` keep their relative order at the end: no tier is ever lost.
 */
export function reorderTiers(list: TierList, tierIds: string[]): void {
  const byId = new Map(list.tiers.map(tier => [tier.id, tier]))
  const ordered = [...new Set(tierIds)].flatMap(id => byId.get(id) ?? [])
  const rest = list.tiers.filter(tier => !ordered.includes(tier))
  list.tiers.splice(0, list.tiers.length, ...ordered, ...rest)
}

/**
 * An item of the list that is the same work as `media` (decision Q12: no duplicates), by shared
 * id first, then by title and year for works known to different sources.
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

/** Add a work to the reserve unless it is already in the list or belongs to another category. */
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
