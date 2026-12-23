<script setup lang="ts">
// Garder un seul élément racine et aucun commentaire à la racine (voir TierItemCard).
import type { SearchResult } from '#shared/types/search'
import { refKey } from '#shared/utils/sources'
import { focusSibling } from '~/utils/focus'
import { displayTitle } from '~/utils/tierlistOps'

const props = defineProps<{ result: SearchResult, inList: boolean }>()
const store = useTierlistStore()

const title = computed(() => displayTitle(props.result, store.list.settings.titleLanguage))
const meta = computed(() => [props.result.format, props.result.year].filter(Boolean).join(' · '))
const previewed = computed(() => store.candidate === props.result)
const label = computed(() => [title.value, meta.value, props.inList ? 'already in your list' : ''].filter(Boolean).join(', '))
const imageFailed = ref(false)

/** 1-9 → ajouter au tier n, 0 → ajouter à Unranked, Entrée/Espace → aperçu, flèches → voisins. */
function onKeydown(event: KeyboardEvent) {
  if (event.ctrlKey || event.metaKey || event.altKey) return
  const target = event.currentTarget as HTMLElement
  if (/^[0-9]$/.test(event.key)) {
    const tier = event.key === '0' ? null : store.list.tiers[Number(event.key) - 1]
    if (tier === undefined) return
    event.preventDefault()
    store.addResult(props.result, tier?.id ?? null)
  }
  else if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault()
    store.previewResult(props.result)
  }
  else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    event.preventDefault()
    focusSibling(target, event.key === 'ArrowLeft' ? -1 : 1)
  }
}
</script>

<template>
  <div
    tabindex="0"
    role="button"
    :aria-label="label"
    :aria-pressed="previewed"
    :title="title"
    :data-result="refKey(result.ref)"
    :data-in-list="inList"
    class="search-result group w-[84px] shrink-0 touch-manipulation select-none rounded-sm p-0.5 outline-none focus-visible:ring-2 focus-visible:ring-primary"
    :class="[inList ? 'is-in-list cursor-pointer' : 'cursor-grab active:cursor-grabbing', previewed && 'bg-primary/15']"
    @click="store.previewResult(result)"
    @keydown="onKeydown"
  >
    <div class="relative h-[114px] w-full overflow-hidden rounded-sm bg-elevated" :style="{ backgroundColor: result.coverColor }">
      <CoverImage
        v-if="result.coverUrl && !imageFailed"
        :url="result.coverUrl"
        loading="lazy"
        class="pointer-events-none size-full object-cover"
        :class="inList && 'opacity-40'"
        @error="imageFailed = true"
      />
      <span v-if="inList" class="pointer-events-none absolute inset-x-0 bottom-0 bg-black/75 py-0.5 text-center text-[10px] font-medium text-white">
        In list
      </span>
    </div>
    <p class="mt-1 line-clamp-3 text-[11px] leading-tight">
      {{ title }}
    </p>
    <p v-if="meta" class="truncate text-[10px] text-muted">
      {{ meta }}
    </p>
  </div>
</template>
