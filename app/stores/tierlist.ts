import { defineStore } from 'pinia'
import type { SearchResult } from '#shared/types/search'
import type { MediaSummary, Tier, TierItem, TierList } from '#shared/types/tierlist'
import { parseTierList } from '#shared/schemas/tierlist'
import { plural } from '#shared/utils/text'
import { plainList, saveListOnExit, useDb } from '~/utils/db'
import { loadDetails, rememberDetails } from '~/utils/details'
import { movedItems } from '~/utils/history'
import { newId } from '~/utils/ids'
import { toMediaSummary } from '~/utils/search/merge'
import type { TierPreset } from '~/utils/tierPresets'
import * as ops from '~/utils/tierlistOps'

export type SaveState = 'saved' | 'pending' | 'saving' | 'error'

/**
 * La tierlist en cours d'édition. `open(id)` la charge depuis IndexedDB, et elle y est enregistrée
 * toute seule, un instant après chaque changement.
 */
export const useTierlistStore = defineStore('tierlist', () => {
  /** Liste vide en attendant qu'une liste soit ouverte ; `ready` fait la différence. */
  const list = ref<TierList>(ops.createTierList('anime'))
  const loadedId = ref<string | null>(null)
  const status = ref<'idle' | 'loading' | 'ready' | 'missing' | 'error'>('idle')
  const saveState = ref<SaveState>('saved')
  const selectedItemId = ref<string | null>(null)
  /** Résultat de recherche affiché dans l'aperçu, pas encore dans la liste. */
  const candidate = ref<SearchResult | null>(null)
  /** Résultats en train d'être glissés vers un tier, par l'identifiant provisoire que le dépôt insère. */
  const draggedResults = new Map<string, SearchResult>()
  /** Dernière action, lue par les lecteurs d'écran (région aria-live). */
  const announcement = ref('')

  const ready = computed(() => status.value === 'ready' && loadedId.value === list.value.id)
  const selectedItem = computed(() =>
    selectedItemId.value ? list.value.items[selectedItemId.value] ?? null : null)
  const itemCount = computed(() => Object.keys(list.value.items).length)
  const history = useListHistory(list)

  // La date de modification et l'historique suivent le contenu, quelle que soit l'action ou le geste
  // qui l'a changé.
  watch(
    () => [list.value.title, list.value.tiers, list.value.unrankedItemIds, list.value.items, list.value.settings],
    () => {
      if (!ready.value) return
      list.value.updatedAt = new Date().toISOString()
      history.record()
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

  /** Écrit tout de suite un changement en attente (avant de quitter la page ou d'ouvrir une autre liste). */
  async function flush() {
    if (saveState.value === 'pending') await save()
  }

  if (import.meta.client) {
    useEventListener(window, 'pagehide', () => {
      // Pas après une erreur : la liste a pu être supprimée depuis dans la bibliothèque.
      if (ready.value && (saveState.value === 'pending' || saveState.value === 'saving')) saveListOnExit(useDb(), list.value)
    })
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
      // Les surveillances voient arriver la liste avant qu'elle soit prête : l'ouvrir n'est pas la
      // modifier.
      await nextTick()
      status.value = 'ready'
      saveState.value = 'saved'
      history.restart()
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

  function announceLocation(itemId: string, prefix = '') {
    const location = ops.locateItem(list.value, itemId)
    if (!location) return
    announcement.value = `${prefix}${itemTitle(itemId)}: ${containerName(location.container)}, position ${location.index + 1}`
  }

  /**
   * Annule ou rétablit le dernier changement, quel qu'il soit, et dit ce qui a bougé. Renvoie
   * l'œuvre concernée s'il n'y en a qu'une, pour lui donner le focus.
   */
  function travel(direction: 'undo' | 'redo', focusedId?: string): string | null {
    const step = ready.value ? history.step(direction) : null
    if (!step) return null
    const done = direction === 'undo' ? 'Undone' : 'Redone'
    const moved = movedItems(step.before, step.after, focusedId)
    if (moved.length !== 1) {
      announcement.value = moved.length
        ? `${done}: ${plural(moved.length, 'work')} changed`
        : `${done}. ${step.left ? plural(step.left, 'change') : 'Nothing'} left to ${direction}`
      return null
    }
    const itemId = moved[0]!
    if (list.value.items[itemId]) announceLocation(itemId, `${done}. `)
    else announcement.value = `${done}. ${ops.displayTitle(step.before.items[itemId]!.media, list.value.settings.titleLanguage)} removed`
    return itemId
  }

  function moveItem(itemId: string, container: ops.ContainerId, index?: number) {
    if (ops.moveItem(list.value, itemId, container, index)) announceLocation(itemId)
  }

  /**
   * Remplace les identifiants d'un tier ou de la réserve ; sert au glisser-déposer (v-model de
   * vue-draggable-plus). Un résultat de recherche déposé là arrive avec un identifiant provisoire
   * (voir `dragResult`) et est ajouté.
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

  /** Identifiant provisoire d'un résultat de recherche pendant qu'on le glisse (le `clone` du geste). */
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

  /** Où se trouve une œuvre, pour les messages : « tier S » ou « Unranked ». */
  function itemPlace(itemId: string): string {
    const location = ops.locateItem(list.value, itemId)
    return location ? containerName(location.container) : 'the list'
  }

  /**
   * Ajoute un résultat de recherche à un tier (ou à la réserve), sauf si l'œuvre est déjà dans la
   * liste. Sa fiche est mise en cache, et complète l'élément quand elle apporte des identifiants
   * d'autres sources.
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
    // Ajouté depuis l'aperçu : continuer à l'afficher, désormais comme élément de la liste.
    if (candidate.value === result) select(item.id)
    void completeItem(list.value.items[item.id]!, result)
    return added
  }

  async function completeItem(item: TierItem, result: SearchResult) {
    let details = result.details ?? null
    try {
      if (details) await rememberDetails(result.ref, details)
      else details = await loadDetails(result.ref, result.category)
    }
    catch {
      return
    }
    if (!details) return
    const known = new Set([item.media.ref, ...item.media.crossRefs].map(ref => ref.provider))
    const extra = details.crossRefs.filter(ref => !known.has(ref.provider))
    if (!extra.length) return
    item.media.crossRefs.push(...extra.map(ref => ({ ...ref })))
    // Les nouveaux identifiants peuvent révéler que l'œuvre était déjà là, venue d'une autre
    // source.
    const others = { ...list.value, items: Object.fromEntries(Object.entries(list.value.items).filter(([id]) => id !== item.id)) }
    const duplicate = ops.findDuplicateItem(others, item.media)
    if (duplicate) {
      const title = itemTitle(item.id)
      // Ni annuler ni rétablir ne doivent ramener un doublon.
      history.forget(item.id)
      if (!ops.removeItem(list.value, item.id)) return
      if (selectedItemId.value === item.id) selectedItemId.value = duplicate.id
      announcement.value = `${title} was already in ${itemPlace(duplicate.id)}`
    }
  }

  /** Ajoute les œuvres d'un plan d'import ; renvoie le nombre d'œuvres ajoutées. */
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

  /** Affiche un résultat de recherche dans l'aperçu. */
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

  /** Dit où se trouve un tier après son déplacement. */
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
    canUndo: history.canUndo, canRedo: history.canRedo, travel,
    open, flush, moveItem, setContainerItems, announceLocation, moveItemVertically, moveItemHorizontally,
    removeItem, addMedia, addResult, dragResult, previewResult, importAdditions, addTier, removeTier, clearTier, moveTier, reorderTiers, announceTier,
    updateTier, select, itemTitle, itemPlace,
  }
})
