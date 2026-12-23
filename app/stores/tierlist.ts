import { defineStore } from 'pinia'
import type { SearchResult } from '#shared/types/search'
import type { MediaSummary, Tier, TierList } from '#shared/types/tierlist'
import { parseTierList } from '#shared/schemas/tierlist'
import { plural } from '#shared/utils/text'
import { plainList, useDb } from '~/utils/db'
import { loadDetails, rememberDetails } from '~/utils/details'
import { newId } from '~/utils/ids'
import { toMediaSummary } from '~/utils/search/merge'
import type { TierPreset } from '~/utils/tierPresets'
import * as ops from '~/utils/tierlistOps'

export type SaveState = 'saved' | 'pending' | 'saving' | 'error'

/**
 * The tierlist being edited. It is loaded from IndexedDB by `open(id)` and saved back
 * automatically, a moment after each change.
 */
export const useTierlistStore = defineStore('tierlist', () => {
  /** Placeholder until a list is opened; `ready` tells them apart. */
  const list = ref<TierList>(ops.createTierList('anime'))
  const loadedId = ref<string | null>(null)
  const status = ref<'idle' | 'loading' | 'ready' | 'missing' | 'error'>('idle')
  const saveState = ref<SaveState>('saved')
  const selectedItemId = ref<string | null>(null)
  /** Search result shown in the preview panel, not in the list yet. */
  const candidate = ref<SearchResult | null>(null)
  /** Search results being dragged into a tier, by the placeholder id the drop inserts. */
  const draggedResults = new Map<string, SearchResult>()
  /** Last action, read out by an aria-live region for screen reader users. */
  const announcement = ref('')

  const ready = computed(() => status.value === 'ready' && loadedId.value === list.value.id)
  const selectedItem = computed(() =>
    selectedItemId.value ? list.value.items[selectedItemId.value] ?? null : null)
  const itemCount = computed(() => Object.keys(list.value.items).length)

  // The modification date follows the content, whichever action or drag changed it.
  watch(
    () => [list.value.title, list.value.tiers, list.value.unrankedItemIds, list.value.items, list.value.settings],
    () => {
      if (ready.value) list.value.updatedAt = new Date().toISOString()
    },
    { deep: true },
  )

  async function save() {
    if (!ready.value) return
    saveState.value = 'saving'
    try {
      await useDb().lists.put(plainList(list.value))
      saveState.value = 'saved'
    }
    catch (error) {
      console.error('Could not save the list', error)
      saveState.value = 'error'
    }
  }

  const debouncedSave = useDebounceFn(save, 400)

  watch(list, () => {
    if (!ready.value) return
    saveState.value = 'pending'
    void debouncedSave()
  }, { deep: true })

  /** Write a pending change now (before leaving the page or opening another list). */
  async function flush() {
    if (saveState.value === 'pending') await save()
  }

  if (import.meta.client) {
    useEventListener(window, 'pagehide', () => void flush())
    useEventListener(document, 'visibilitychange', () => {
      if (document.visibilityState === 'hidden') void flush()
    })
  }

  async function open(id: string) {
    await flush()
    status.value = 'loading'
    selectedItemId.value = null
    candidate.value = null
    try {
      const stored = await useDb().lists.get(id)
      if (!stored) {
        status.value = 'missing'
        return
      }
      const parsed = parseTierList(stored)
      if (!parsed.ok) {
        console.error('Stored list is invalid', parsed.error)
        status.value = 'error'
        return
      }
      list.value = parsed.list
      loadedId.value = parsed.list.id
      status.value = 'ready'
      saveState.value = 'saved'
      if (parsed.repaired.length) {
        console.warn('Stored list repaired', parsed.repaired)
        await save()
      }
    }
    catch (error) {
      console.error('Could not open the list', error)
      status.value = 'error'
    }
  }

  function containerName(container: ops.ContainerId): string {
    if (container === null) return 'Unranked'
    return `tier ${list.value.tiers.find(tier => tier.id === container)?.label || '(unnamed)'}`
  }

  function itemTitle(itemId: string): string {
    const item = list.value.items[itemId]
    return item ? ops.displayTitle(item.media, list.value.settings.titleLanguage) : 'Item'
  }

  function announceLocation(itemId: string) {
    const location = ops.locateItem(list.value, itemId)
    if (!location) return
    announcement.value = `${itemTitle(itemId)}: ${containerName(location.container)}, position ${location.index + 1}`
  }

  function moveItem(itemId: string, container: ops.ContainerId, index?: number) {
    if (ops.moveItem(list.value, itemId, container, index)) announceLocation(itemId)
  }

  /**
   * Replace the ids of a tier or of the reserve; used by drag and drop (vue-draggable-plus v-model).
   * A search result dropped there arrives as a placeholder id (see `dragResult`) and is added.
   */
  function setContainerItems(container: ops.ContainerId, itemIds: string[]) {
    const ids = ops.containerItems(list.value, container)
    if (!ids) return
    const dropped = itemIds.findIndex(id => draggedResults.has(id))
    if (dropped === -1) {
      ids.splice(0, ids.length, ...itemIds)
      return
    }
    const result = draggedResults.get(itemIds[dropped]!)!
    draggedResults.clear()
    ids.splice(0, ids.length, ...itemIds.filter(id => !!list.value.items[id]))
    addResult(result, container, dropped)
  }

  /** Placeholder id standing for a search result while it is dragged (the `clone` of the drag). */
  function dragResult(result: SearchResult): string {
    const id = `result:${newId()}`
    draggedResults.set(id, result)
    return id
  }

  function moveItemVertically(itemId: string, delta: -1 | 1) {
    if (ops.moveItemVertically(list.value, itemId, delta)) announceLocation(itemId)
  }

  function moveItemHorizontally(itemId: string, delta: -1 | 1) {
    if (ops.moveItemHorizontally(list.value, itemId, delta)) announceLocation(itemId)
  }

  function removeItem(itemId: string) {
    const title = itemTitle(itemId)
    if (!ops.removeItem(list.value, itemId)) return
    if (selectedItemId.value === itemId) selectedItemId.value = null
    announcement.value = `${title} removed`
  }

  function addMedia(media: MediaSummary): ops.AddMediaResult {
    const result = ops.addMedia(list.value, media)
    if (result.status === 'added') announcement.value = `${itemTitle(result.item.id)} added to Unranked`
    return result
  }

  /** Where an item is, for messages: "tier S" or "Unranked". */
  function itemPlace(itemId: string): string {
    const location = ops.locateItem(list.value, itemId)
    return location ? containerName(location.container) : 'the list'
  }

  /**
   * Add a search result to a tier (or the reserve), unless the work is already in the list.
   * Its details are cached, and those that bring ids from other sources complete the item.
   */
  function addResult(result: SearchResult, container: ops.ContainerId = null, index?: number): ops.AddMediaResult {
    const added = ops.addMedia(list.value, toMediaSummary(result))
    if (added.status === 'duplicate') {
      announcement.value = `${itemTitle(added.item.id)} is already in ${itemPlace(added.item.id)}`
      return added
    }
    if (added.status !== 'added') return added
    const { item } = added
    if (container !== null || index !== undefined) ops.moveItem(list.value, item.id, container, index)
    announceLocation(item.id)
    // Added from the preview: keep showing it, now as an item of the list.
    if (candidate.value === result) select(item.id)
    void completeItem(item.id, result)
    return added
  }

  async function completeItem(itemId: string, result: SearchResult) {
    let details = result.details ?? null
    try {
      if (details) await rememberDetails(result.ref, details)
      else details = await loadDetails(result.ref, result.category)
    }
    catch {
      return
    }
    const item = list.value.items[itemId]
    if (!details || !item) return
    const known = new Set([item.media.ref, ...item.media.crossRefs].map(ref => ref.provider))
    const extra = details.crossRefs.filter(ref => !known.has(ref.provider))
    if (!extra.length) return
    item.media.crossRefs.push(...extra.map(ref => ({ ...ref })))
    // The new ids can reveal that the work was already there under another source.
    const others = { ...list.value, items: Object.fromEntries(Object.entries(list.value.items).filter(([id]) => id !== itemId)) }
    const duplicate = ops.findDuplicateItem(others, item.media)
    if (duplicate) {
      const title = itemTitle(itemId)
      ops.removeItem(list.value, itemId)
      if (selectedItemId.value === itemId) selectedItemId.value = duplicate.id
      announcement.value = `${title} was already in ${itemPlace(duplicate.id)}`
    }
  }

  /** Add the works of an import plan; returns how many were added. */
  function importAdditions(additions: { media: MediaSummary, tierId: string | null }[]): number {
    let added = 0
    for (const { media, tierId } of additions) {
      const result = ops.addMedia(list.value, media)
      if (result.status !== 'added') continue
      added++
      if (tierId) ops.moveItem(list.value, result.item.id, tierId)
    }
    announcement.value = `${plural(added, 'work')} imported`
    return added
  }

  /** Show a search result in the preview panel. */
  function previewResult(result: SearchResult | null) {
    candidate.value = result
    if (result) selectedItemId.value = null
  }

  function addTier(preset?: Partial<TierPreset>, index?: number): Tier {
    return ops.addTier(list.value, preset, index)
  }

  function removeTier(tierId: string) {
    ops.removeTier(list.value, tierId)
  }

  function clearTier(tierId: string) {
    const tier = list.value.tiers.find(t => t.id === tierId)
    if (!tier) return
    list.value.unrankedItemIds.push(...tier.itemIds.splice(0))
  }

  function moveTier(tierId: string, delta: -1 | 1) {
    ops.moveTier(list.value, tierId, delta)
    announceTier(tierId)
  }

  function reorderTiers(tierIds: string[]) {
    ops.reorderTiers(list.value, tierIds)
  }

  /** Say where a tier now is, after it was moved. */
  function announceTier(tierId: string) {
    const index = list.value.tiers.findIndex(tier => tier.id === tierId)
    if (index === -1) return
    const label = list.value.tiers[index]!.label || '(unnamed)'
    announcement.value = `Tier ${label} is now ${index + 1} of ${list.value.tiers.length}`
  }

  function updateTier(tierId: string, patch: Partial<Pick<Tier, 'label' | 'color'>>) {
    const tier = list.value.tiers.find(t => t.id === tierId)
    if (tier) Object.assign(tier, patch)
  }

  function select(itemId: string | null) {
    selectedItemId.value = itemId
    if (itemId) candidate.value = null
  }

  return {
    list, status, ready, saveState, selectedItemId, selectedItem, itemCount, announcement, candidate,
    open, flush, moveItem, setContainerItems, announceLocation, moveItemVertically, moveItemHorizontally,
    removeItem, addMedia, addResult, dragResult, previewResult, importAdditions, addTier, removeTier, clearTier, moveTier, reorderTiers, announceTier,
    updateTier, select, itemTitle, itemPlace,
  }
})
