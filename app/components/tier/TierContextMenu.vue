<script setup lang="ts">
import type { ContextMenuItem } from '@nuxt/ui'

// Les classes données au menu vont à l'élément qu'il enveloppe.
defineOptions({ inheritAttrs: false })

const store = useTierlistStore()

/** Œuvre sous le pointeur à l'ouverture du menu contextuel ; null sur un espace vide. */
const menuItemId = ref<string | null>(null)

function onContextMenu(event: MouseEvent) {
  const element = (event.target as HTMLElement | null)?.closest<HTMLElement>('[data-item-id]')
  menuItemId.value = element?.dataset.itemId ?? null
}

const menuItems = computed<ContextMenuItem[][]>(() => {
  const id = menuItemId.value
  if (!id) {
    return [[{ label: 'Add tier', icon: 'i-lucide-plus', onSelect: () => store.addTier() }]]
  }
  const tierEntries: ContextMenuItem[] = store.list.tiers.map((tier, index) => ({
    'label': tier.label || '(unnamed)',
    'kbds': index < 9 ? [String(index + 1)] : undefined,
    'data-move-to': tier.id,
    'onSelect': () => store.moveItem(id, tier.id),
  }))
  return [
    [{ type: 'label', label: store.itemTitle(id) }],
    [
      { label: 'Show details', icon: 'i-lucide-info', kbds: ['enter'], onSelect: () => store.select(id) },
      {
        label: 'Move to',
        icon: 'i-lucide-move',
        children: [tierEntries, [{ 'label': 'Unranked', 'kbds': ['0'], 'data-move-to': 'unranked', 'onSelect': () => store.moveItem(id, null) }]],
      },
    ],
    [{ label: 'Remove', icon: 'i-lucide-trash-2', color: 'error', kbds: ['delete'], onSelect: () => store.removeItem(id) }],
  ]
})
</script>

<template>
  <UContextMenu :items="menuItems">
    <div v-bind="$attrs" @contextmenu.capture="onContextMenu">
      <slot />
    </div>
  </UContextMenu>
</template>
