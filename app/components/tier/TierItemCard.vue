<script setup lang="ts">
// Keep exactly one root element and no root-level comment: SortableJS maps DOM children to array
// indexes, and a comment would turn the component into a fragment that Vue cannot remove once
// SortableJS has moved its element.
import { focusSibling } from '~/utils/focus'
import { ITEM_SIZES } from '~/utils/tierPresets'
import { displayTitle } from '~/utils/tierlistOps'

const props = defineProps<{ itemId: string }>()
const store = useTierlistStore()

const item = computed(() => store.list.items[props.itemId])
const size = computed(() => ITEM_SIZES[store.list.settings.itemSize])
const title = computed(() => item.value ? displayTitle(item.value.media, store.list.settings.titleLanguage) : '')
const selected = computed(() => store.selectedItemId === props.itemId)
const imageFailed = ref(false)

function focusItem(id: string) {
  nextTick(() => document.querySelector<HTMLElement>(`[data-item-id="${CSS.escape(id)}"]`)?.focus())
}

/**
 * Keyboard alternative to drag and drop (SortableJS has none):
 * 1-9 → tier n, 0 → Unranked, Alt+arrows → move, arrows → focus neighbours,
 * Enter/Space → show in the preview, Delete → remove.
 */
function onKeydown(event: KeyboardEvent) {
  const id = props.itemId
  const target = event.currentTarget as HTMLElement
  if (event.ctrlKey || event.metaKey) return

  if (event.altKey) {
    const moves: Record<string, () => void> = {
      ArrowUp: () => store.moveItemVertically(id, -1),
      ArrowDown: () => store.moveItemVertically(id, 1),
      ArrowLeft: () => store.moveItemHorizontally(id, -1),
      ArrowRight: () => store.moveItemHorizontally(id, 1),
    }
    const move = moves[event.key]
    if (move) {
      event.preventDefault()
      move()
      focusItem(id)
    }
    return
  }

  if (/^[1-9]$/.test(event.key)) {
    const tier = store.list.tiers[Number(event.key) - 1]
    if (tier) {
      event.preventDefault()
      store.moveItem(id, tier.id)
      focusItem(id)
    }
  }
  else if (event.key === '0') {
    event.preventDefault()
    store.moveItem(id, null)
    focusItem(id)
  }
  else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    event.preventDefault()
    focusSibling(target, event.key === 'ArrowLeft' ? -1 : 1)
  }
  else if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault()
    store.select(id)
  }
  else if (event.key === 'Delete' || event.key === 'Backspace') {
    event.preventDefault()
    const next = (target.nextElementSibling ?? target.previousElementSibling) as HTMLElement | null
    store.removeItem(id)
    if (next?.dataset.itemId) focusItem(next.dataset.itemId)
  }
}
</script>

<template>
  <div
    :data-item-id="itemId"
    tabindex="0"
    role="button"
    :aria-label="title"
    :aria-pressed="selected"
    :title="title"
    class="tier-item relative shrink-0 cursor-grab touch-manipulation select-none overflow-hidden bg-elevated outline-none focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-primary active:cursor-grabbing"
    :class="selected && 'ring-2 ring-inset ring-primary'"
    :style="{ width: `${size.width}px`, height: `${size.height}px`, backgroundColor: item?.media.coverColor }"
    @click="store.select(itemId)"
    @keydown="onKeydown"
  >
    <template v-if="item">
      <CoverImage
        v-if="!imageFailed && item.media.coverUrl"
        :url="item.media.coverUrl"
        loading="lazy"
        class="pointer-events-none size-full object-cover"
        @error="imageFailed = true"
      />
      <span
        v-if="imageFailed || !item.media.coverUrl || store.list.settings.showTitles"
        class="pointer-events-none absolute inset-x-0 bottom-0 line-clamp-3 bg-black/75 px-1 py-0.5 text-[10px] leading-tight text-white"
      >{{ title }}</span>
    </template>
  </div>
</template>
