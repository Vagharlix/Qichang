<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import type { ItemSize, TitleLanguage } from '#shared/types/tierlist'
import { plural } from '#shared/utils/text'
import { downloadBlob, fileNameFor, formatBytes } from '~/utils/download'
import { ITEM_DRAG_OPTIONS } from '~/utils/dragOptions'
import { downloadListCsv, downloadListJson } from '~/utils/exportFile'
import type { ExportFormat } from '~/utils/exportImage'
import { exportTierListImage, FILE_EXTENSIONS } from '~/utils/exportImage'
import { focusItem } from '~/utils/focus'
import { CATEGORY_LABELS } from '~/utils/tierPresets'

const route = useRoute()
const store = useTierlistStore()
const toast = useToast()
const exporting = ref(false)
const exportProgress = ref<{ loaded: number, total: number } | null>(null)
const includeUnranked = ref(false)
const importOpen = ref(false)

useHead({ title: () => (store.ready ? `${store.list.title} · TierMaker` : 'TierMaker') })

watch(() => route.params.id, id => store.open(String(id)), { immediate: true })
onBeforeRouteLeave(() => store.flush())

/** Au clavier, le focus suit l'œuvre qui revient ou qui bouge ; les boutons, eux, gardent le leur. */
function travelWithFocus(direction: 'undo' | 'redo') {
  // Rien pendant qu'on glisse une couverture (SortableJS perdrait le fil), ni derrière une fenêtre
  // qui cache la liste.
  if (document.querySelector(`.${ITEM_DRAG_OPTIONS.dragClass}, [data-slot="overlay"]`)) return
  const focused = document.activeElement
  const itemId = store.travel(direction, focused instanceof HTMLElement ? focused.dataset.itemId : undefined)
  if (itemId) focusItem(itemId)
}

// Dans un champ de texte, ces raccourcis restent ceux du champ.
defineShortcuts({
  meta_z: () => travelWithFocus('undo'),
  meta_shift_z: () => travelWithFocus('redo'),
  ctrl_y: () => travelWithFocus('redo'),
})

const sizeItems: { label: string, value: ItemSize }[] = [
  { label: 'Small', value: 'small' },
  { label: 'Medium', value: 'medium' },
  { label: 'Large', value: 'large' },
]
const languageItems: { label: string, value: TitleLanguage }[] = [
  { label: 'English', value: 'english' },
  { label: 'Romaji', value: 'romaji' },
  { label: 'Native', value: 'native' },
]

const saveLabel = computed(() => ({
  saved: 'Saved',
  pending: 'Saving…',
  saving: 'Saving…',
  error: 'Not saved',
})[store.saveState])

/** Une grande liste met du temps à charger ses couvertures : le bouton les compte. */
const exportLabel = computed(() => {
  const progress = exportProgress.value
  if (!exporting.value || !progress || progress.total < 50) return 'Export image'
  return `Loading covers ${progress.loaded.toLocaleString('en')} / ${progress.total.toLocaleString('en')}`
})

async function exportImage(format: ExportFormat = 'auto') {
  if (exporting.value) return
  exporting.value = true
  exportProgress.value = null
  try {
    const result = await exportTierListImage(store.list, {
      format,
      includeUnranked: includeUnranked.value,
      onProgress: (loaded, total) => { exportProgress.value = { loaded, total } },
    })
    downloadBlob(result.blob, fileNameFor(store.list.title, FILE_EXTENSIONS[result.format]))
    if (result.pngBytes) {
      toast.add({
        title: `Saved as JPEG (${formatBytes(result.blob.size)})`,
        description: `A PNG of this list would weigh ${formatBytes(result.pngBytes)}. For the PNG anyway: Share, then Image (.png).`,
        color: 'info',
        icon: 'i-lucide-image-down',
      })
    }
    if (result.missingCovers) {
      toast.add({
        title: `${plural(result.missingCovers, 'cover')} could not be loaded`,
        description: 'They are drawn as a coloured box with the title.',
        color: 'warning',
      })
    }
  }
  catch (error) {
    toast.add({ title: 'Export failed', description: error instanceof Error ? error.message : String(error), color: 'error' })
  }
  finally {
    exporting.value = false
    exportProgress.value = null
  }
}

/**
 * Le partage reste simple (ni compte, ni stockage sur le serveur) : un fichier à envoyer. Le
 * fichier .json est la tierlist elle-même, que l'ami ouvre avec « Import file » ; l'image sert à la
 * montrer.
 */
const shareItems = computed<DropdownMenuItem[][]>(() => [
  [
    {
      'label': 'Tierlist file (.json)',
      'description': 'To send: your friend opens it with Import file, in My tierlists, and can edit it.',
      'icon': 'i-lucide-file-json',
      'data-share': 'json',
      'onSelect': () => downloadListJson(store.list),
    },
    {
      'label': 'Image (.png)',
      'description': 'To post or send as a picture. Every pixel kept, but heavy for a big list.',
      'icon': 'i-lucide-image',
      'disabled': !store.list.tiers.length || exporting.value,
      'data-share': 'png',
      'onSelect': () => void exportImage('png'),
    },
    {
      'label': 'Image, smaller file (.jpg)',
      'description': 'About 5 times lighter, nearly the same look: for big lists and chat apps.',
      'icon': 'i-lucide-image-minus',
      'disabled': !store.list.tiers.length || exporting.value,
      'data-share': 'jpg',
      'onSelect': () => void exportImage('jpeg'),
    },
  ],
  [
    { 'label': 'Spreadsheet (.csv)', 'icon': 'i-lucide-sheet', 'data-share': 'csv', 'onSelect': () => downloadListCsv(store.list) },
  ],
])
</script>

<template>
  <div>
    <AppHeader wide>
      <span
        v-if="store.ready"
        id="save-state"
        class="mr-2 flex items-center gap-1 text-xs"
        :class="store.saveState === 'error' ? 'text-error' : 'text-muted'"
        role="status"
        :data-state="store.saveState"
      >
        <UIcon :name="store.saveState === 'error' ? 'i-lucide-cloud-alert' : 'i-lucide-check'" class="size-3.5" />
        {{ saveLabel }}
      </span>
    </AppHeader>

    <main class="mx-auto max-w-screen-2xl space-y-4 px-4 py-4">
      <div v-if="store.status === 'loading' || store.status === 'idle'" class="space-y-2">
        <USkeleton class="h-10 w-1/2" />
        <USkeleton class="h-96" />
      </div>

      <UAlert
        v-else-if="store.status === 'missing' || store.status === 'error'"
        id="list-unavailable"
        :data-status="store.status"
        :color="store.status === 'missing' ? 'neutral' : 'error'"
        variant="subtle"
        :title="store.status === 'missing' ? 'This tierlist does not exist in this browser' : 'This tierlist could not be opened'"
        description="Lists are saved in the browser where they were made. Import its .json file to open it here."
        :actions="[{ label: 'My tierlists', to: '/lists', color: 'neutral', variant: 'outline' }]"
      />

      <template v-else>
        <div class="flex flex-wrap items-center gap-2">
          <UInput
            id="list-title"
            v-model="store.list.title"
            aria-label="Tierlist title"
            :maxlength="200"
            size="xl"
            variant="ghost"
            class="min-w-48 flex-1"
            :ui="{ base: 'font-semibold' }"
          />
          <UBadge :data-category="store.list.category" :label="CATEGORY_LABELS[store.list.category]" color="primary" variant="subtle" />
        </div>

        <div class="flex flex-wrap items-center gap-2" role="toolbar" aria-label="Tierlist actions">
          <UTooltip text="Undo" :kbds="['meta', 'z']">
            <UButton id="undo" icon="i-lucide-undo-2" aria-label="Undo" color="neutral" variant="outline" :disabled="!store.canUndo" @click="store.travel('undo')" />
          </UTooltip>
          <UTooltip text="Redo" :kbds="['meta', 'shift', 'z']">
            <UButton id="redo" icon="i-lucide-redo-2" aria-label="Redo" color="neutral" variant="outline" :disabled="!store.canRedo" @click="store.travel('redo')" />
          </UTooltip>
          <UButton id="add-tier" icon="i-lucide-plus" label="Add tier" color="neutral" variant="outline" @click="store.addTier()" />
          <UButton id="open-import" icon="i-lucide-import" label="Import list" color="neutral" variant="outline" @click="importOpen = true" />

          <UPopover>
            <UButton icon="i-lucide-settings-2" label="Display" color="neutral" variant="outline" />
            <template #content>
              <div class="w-64 space-y-3 p-3">
                <UFormField label="Cover size">
                  <USelect v-model="store.list.settings.itemSize" :items="sizeItems" class="w-full" />
                </UFormField>
                <UFormField label="Title language">
                  <USelect v-model="store.list.settings.titleLanguage" :items="languageItems" class="w-full" />
                </UFormField>
                <USwitch v-model="store.list.settings.showTitles" label="Show titles on covers" />
              </div>
            </template>
          </UPopover>

          <div class="ml-auto flex flex-wrap items-center gap-2">
            <USwitch id="include-unranked" v-model="includeUnranked" label="Include unranked" size="sm" />
            <UButton id="export-image" icon="i-lucide-image-down" :label="exportLabel" :loading="exporting" :disabled="!store.list.tiers.length" title="PNG, or a lighter JPEG when the PNG would weigh over 8 MB" @click="exportImage()" />
            <UDropdownMenu :items="shareItems" :content="{ align: 'end' }" :ui="{ content: 'w-80', itemDescription: 'whitespace-normal' }">
              <UButton data-action="share" icon="i-lucide-share-2" label="Share" trailing-icon="i-lucide-chevron-down" color="neutral" variant="outline" />
            </UDropdownMenu>
          </div>
        </div>

        <!-- Écran large : les tiers à gauche et, à droite, une colonne qui reste visible avec la
             recherche, la fiche et Unranked, pour pouvoir glisser des couvertures à tout moment.
             Fenêtre plus étroite : l'un sous l'autre, recherche, fiche, tiers, puis Unranked. -->
        <div class="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start xl:grid-cols-[minmax(0,1fr)_26rem]">
          <TierBoard class="order-3 lg:order-1" />
          <div class="contents lg:sticky lg:top-4 lg:order-2 lg:flex lg:max-h-[calc(100dvh-2rem)] lg:flex-col lg:gap-4 lg:overflow-y-auto">
            <SearchPanel class="order-1 lg:shrink-0" />
            <TierItemPreview class="order-2 lg:shrink-0" />
            <TierReserve class="order-4 lg:flex lg:min-h-48 lg:flex-1 lg:flex-col" />
          </div>
        </div>

        <details class="text-sm text-muted">
          <summary class="cursor-pointer">
            Keyboard shortcuts
          </summary>
          <ul class="mt-2 space-y-1 pl-4">
            <li><UKbd value="1" />–<UKbd value="9" /> move the focused cover to that tier, <UKbd value="0" /> back to Unranked</li>
            <li><UKbd value="alt" /> + arrows move it within or between tiers; arrows alone move the focus</li>
            <li><UKbd value="enter" /> shows its details, <UKbd value="delete" /> removes it; right-click opens the menu</li>
            <li><UKbd value="meta" /> + <UKbd value="z" /> undoes the last change to the list, <UKbd value="meta" /> + <UKbd value="shift" /> + <UKbd value="z" /> or <UKbd value="ctrl" /> + <UKbd value="y" /> redoes it</li>
            <li><UKbd value="/" /> goes to the search box; on a result, <UKbd value="1" />–<UKbd value="9" /> adds it to that tier and <UKbd value="0" /> to Unranked</li>
          </ul>
        </details>
      </template>

      <ImportModal v-if="store.ready" v-model:open="importOpen" />

      <div id="announcement" class="sr-only" aria-live="polite" aria-atomic="true">
        {{ store.announcement }}
      </div>
    </main>
  </div>
</template>
