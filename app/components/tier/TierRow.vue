<script setup lang="ts">
import { VueDraggable } from 'vue-draggable-plus'
import { ITEM_DRAG_OPTIONS } from '~/utils/dragOptions'
import { ITEM_SIZES, TIER_PALETTE, readableTextColor } from '~/utils/tierPresets'

const props = defineProps<{ tierId: string, index: number }>()
const store = useTierlistStore()

const tier = computed(() => store.list.tiers.find(t => t.id === props.tierId)!)
const isFirst = computed(() => props.index === 0)
const isLast = computed(() => props.index === store.list.tiers.length - 1)
const minHeight = computed(() => `${ITEM_SIZES[store.list.settings.itemSize].height}px`)
const labelColor = computed(() => readableTextColor(tier.value.color))
const editorOpen = ref(false)

const itemIds = computed({
  get: () => tier.value.itemIds,
  set: ids => store.setContainerItems(props.tierId, ids),
})

function onDragEnd(event: { item: HTMLElement }) {
  if (event.item.dataset.itemId) store.announceLocation(event.item.dataset.itemId)
}

function setLabel(value: string | number) {
  store.updateTier(props.tierId, { label: String(value).slice(0, 40) })
}

function setColor(event: Event) {
  store.updateTier(props.tierId, { color: (event.target as HTMLInputElement).value })
}

/** Couleur choisie : le champ rend le focus, sinon il garderait Ctrl+Z pour lui comme un champ de texte. */
function leaveColorField(event: Event) {
  (event.target as HTMLInputElement).blur()
}

function insertTier(offset: 0 | 1) {
  store.addTier(undefined, props.index + offset)
  editorOpen.value = false
}

function deleteTier() {
  editorOpen.value = false
  store.removeTier(props.tierId)
}
</script>

<template>
  <div class="flex border-b border-default bg-default last:border-b-0" :data-tier-id="tierId">
    <UPopover v-model:open="editorOpen" :content="{ side: 'right', align: 'start' }">
      <button
        type="button"
        class="flex w-20 shrink-0 cursor-pointer items-center justify-center p-1 text-center font-semibold break-words outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-inset sm:w-24"
        :class="tier.label.length <= 3 ? 'text-2xl' : 'text-sm'"
        :style="{ backgroundColor: tier.color, color: labelColor, minHeight }"
        :aria-label="`Edit tier ${tier.label || '(unnamed)'}`"
        data-action="edit-tier"
      >
        <span class="line-clamp-4 w-full">{{ tier.label }}</span>
      </button>

      <template #content>
        <div class="w-64 space-y-3 p-3" :data-tier-editor="tierId">
          <UFormField label="Label">
            <UInput :model-value="tier.label" :maxlength="40" class="w-full" autofocus @update:model-value="setLabel" />
          </UFormField>

          <UFormField label="Colour">
            <div class="flex flex-wrap gap-1.5">
              <button
                v-for="color in TIER_PALETTE"
                :key="color"
                type="button"
                class="size-6 cursor-pointer rounded-sm ring-offset-1 ring-offset-default outline-none focus-visible:ring-2 focus-visible:ring-primary"
                :class="tier.color.toLowerCase() === color && 'ring-2 ring-inverted'"
                :style="{ backgroundColor: color }"
                :aria-label="`Colour ${color}`"
                :data-color="color"
                @click="store.updateTier(tierId, { color })"
              />
              <label class="relative size-6 cursor-pointer overflow-hidden rounded-sm border border-default" title="Custom colour">
                <span class="sr-only">Custom colour</span>
                <input type="color" :value="tier.color" class="absolute inset-0 size-full cursor-pointer opacity-0" @input="setColor" @change="leaveColorField">
                <UIcon name="i-lucide-pipette" class="size-full p-1 text-muted" />
              </label>
            </div>
          </UFormField>

          <div class="grid grid-cols-2 gap-1.5">
            <UButton size="xs" color="neutral" variant="soft" icon="i-lucide-arrow-up-to-line" label="Add above" data-action="add-above" @click="insertTier(0)" />
            <UButton size="xs" color="neutral" variant="soft" icon="i-lucide-arrow-down-to-line" label="Add below" @click="insertTier(1)" />
            <UButton size="xs" color="neutral" variant="soft" icon="i-lucide-eraser" label="Clear items" :disabled="!tier.itemIds.length" @click="store.clearTier(tierId)" />
            <UButton size="xs" color="error" variant="soft" icon="i-lucide-trash-2" label="Delete tier" data-action="delete-tier" @click="deleteTier" />
          </div>
        </div>
      </template>
    </UPopover>

    <VueDraggable
      v-model="itemIds"
      v-bind="ITEM_DRAG_OPTIONS"
      class="flex min-w-0 flex-1 flex-wrap content-start bg-default"
      :style="{ minHeight }"
      :data-container="tierId"
      :aria-label="`Tier ${tier.label || '(unnamed)'}`"
      role="group"
      @end="onDragEnd"
    >
      <TierItemCard v-for="id in tier.itemIds" :key="id" :item-id="id" />
    </VueDraggable>

    <div class="flex shrink-0 flex-col items-center justify-center border-l border-default bg-muted px-0.5">
      <UButton
        size="xs" color="neutral" variant="ghost" icon="i-lucide-chevron-up"
        :disabled="isFirst" :aria-label="`Move tier ${tier.label} up`" @click="store.moveTier(tierId, -1)"
      />
      <span class="tier-handle flex cursor-grab touch-none items-center p-0.5 text-dimmed hover:text-default active:cursor-grabbing" title="Drag to move the tier" aria-hidden="true">
        <UIcon name="i-lucide-grip-horizontal" class="size-4" />
      </span>
      <UButton
        size="xs" color="neutral" variant="ghost" icon="i-lucide-chevron-down" data-action="move-down"
        :disabled="isLast" :aria-label="`Move tier ${tier.label} down`" @click="store.moveTier(tierId, 1)"
      />
    </div>
  </div>
</template>
