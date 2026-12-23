<script setup lang="ts">
import { VueDraggable } from 'vue-draggable-plus'
import { TIER_DRAG_OPTIONS } from '~/utils/dragOptions'

const store = useTierlistStore()

// Ici se glissent les tiers entiers, par leur poignée ; les couvertures, par la liste de chaque
// rang.
const tierIds = computed({
  get: () => store.list.tiers.map(tier => tier.id),
  set: ids => store.reorderTiers(ids),
})

function onTierDragEnd(event: { item: HTMLElement }) {
  if (event.item.dataset.tierId) store.announceTier(event.item.dataset.tierId)
}
</script>

<template>
  <TierContextMenu>
    <div class="overflow-hidden rounded-md border border-default" role="group" aria-label="Tiers">
      <VueDraggable v-model="tierIds" v-bind="TIER_DRAG_OPTIONS" @end="onTierDragEnd">
        <TierRow v-for="(id, index) in tierIds" :key="id" :tier-id="id" :index="index" />
      </VueDraggable>
      <p v-if="!store.list.tiers.length" class="p-4 text-sm text-muted">
        No tiers. Add one from the toolbar.
      </p>
    </div>
  </TierContextMenu>
</template>
