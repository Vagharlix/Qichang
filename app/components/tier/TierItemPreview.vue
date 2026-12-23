<script setup lang="ts">
import type { MediaSummary } from '#shared/types/tierlist'
import { SOURCES, sourceUrl } from '#shared/utils/sources'
import { displayTitle, findDuplicateItem, locateItem } from '~/utils/tierlistOps'

const store = useTierlistStore()
const item = computed(() => store.selectedItem)
/** L'œuvre affichée : un résultat de recherche (pas encore dans la liste) ou un élément de la liste. */
const media = computed<MediaSummary | null>(() => store.candidate ?? item.value?.media ?? null)
const { details, loading, error } = useMediaDetails(() => store.candidate ?? item.value?.media ?? null)

const title = computed(() => media.value ? displayTitle(media.value, store.list.settings.titleLanguage) : '')
const otherTitles = computed(() => {
  const t = media.value?.title
  if (!t) return []
  return [...new Set([t.english, t.romaji, t.native].filter((v): v is string => !!v && v !== title.value))]
})
const location = computed(() => item.value ? locateItem(store.list, item.value.id) : null)
/** Pour un résultat de recherche : l'élément de la liste qui contient déjà cette œuvre, s'il existe. */
const existing = computed(() => store.candidate ? findDuplicateItem(store.list, store.candidate) : undefined)
const provider = computed(() => media.value ? SOURCES[media.value.ref.provider].name : '')
const link = computed(() => media.value ? sourceUrl(media.value.ref, media.value.category) : null)
const otherLinks = computed(() => {
  const m = media.value
  if (!m) return []
  return m.crossRefs
    .map(ref => ({ name: SOURCES[ref.provider].name, url: sourceUrl(ref, m.category) }))
    .filter((entry): entry is { name: string, url: string } => !!entry.url)
})
const facts = computed(() => {
  const m = media.value
  if (!m) return []
  return [m.format, m.year?.toString(), m.countryOfOrigin, ...(details.value?.facts ?? []), m.isAdult ? '18+' : undefined]
    .filter(Boolean) as string[]
})
const expanded = ref(false)
watch(media, () => { expanded.value = false })

function close() {
  store.previewResult(null)
  store.select(null)
}

function add(container: string | null) {
  if (store.candidate) store.addResult(store.candidate, container)
}
</script>

<template>
  <section
    v-if="media"
    id="preview"
    :aria-label="store.candidate ? 'Search result' : 'Selected work'"
    class="flex gap-4 rounded-md border border-default bg-elevated/50 p-3"
    :data-kind="store.candidate ? 'result' : 'item'"
    :data-provider="media.ref.provider"
  >
    <CoverImage
      v-if="media.coverUrl"
      :url="media.coverUrl"
      class="h-36 w-24 shrink-0 rounded-sm object-cover sm:h-44 sm:w-30"
      :style="{ backgroundColor: media.coverColor }"
    />
    <div v-else class="flex h-36 w-24 shrink-0 items-center justify-center rounded-sm bg-elevated p-2 text-center text-xs text-muted sm:h-44 sm:w-30">
      No cover
    </div>
    <div class="min-w-0 flex-1 space-y-2">
      <div class="flex items-start justify-between gap-2">
        <div class="min-w-0">
          <h2 class="text-lg font-semibold leading-snug">
            {{ title }}
          </h2>
          <p v-for="other in otherTitles" :key="other" class="truncate text-sm text-muted">
            {{ other }}
          </p>
        </div>
        <UButton icon="i-lucide-x" color="neutral" variant="ghost" size="sm" aria-label="Close details" @click="close" />
      </div>

      <div class="flex flex-wrap items-center gap-1.5">
        <UBadge v-for="fact in facts" :key="fact" :label="fact" color="neutral" variant="subtle" />
        <UBadge v-for="genre in details?.genres ?? []" :key="genre" :label="genre" color="neutral" variant="outline" />
      </div>

      <div class="text-sm" aria-live="polite">
        <USkeleton v-if="loading" class="h-12 w-full" />
        <p v-else-if="error" class="text-muted">
          {{ error }}
        </p>
        <template v-else-if="details?.description">
          <p id="preview-description" class="whitespace-pre-line" :class="!expanded && 'line-clamp-4'">
            {{ details.description }}
          </p>
          <UButton
            v-if="details.description.length > 280"
            :label="expanded ? 'Show less' : 'Show more'"
            variant="link"
            color="neutral"
            size="xs"
            class="px-0"
            :aria-expanded="expanded"
            @click="expanded = !expanded"
          />
        </template>
        <p v-else-if="details" class="text-muted">
          No summary available.
        </p>
      </div>

      <p class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
        <ULink v-if="link" :to="link" target="_blank" class="text-primary">
          View on {{ provider }}
          <UIcon name="i-lucide-external-link" class="inline size-3 align-[-1px]" />
        </ULink>
        <ULink v-for="other in otherLinks" :key="other.url" :to="other.url" target="_blank">
          {{ other.name }}
        </ULink>
        <span v-if="details?.description">Summary from {{ provider }}</span>
        <span v-if="media.ref.provider === 'custom'">Added by hand</span>
      </p>

      <div v-if="store.candidate && existing" class="flex flex-wrap items-center gap-2 text-sm">
        <UIcon name="i-lucide-circle-check" class="size-4 text-success" />
        Already in {{ store.itemPlace(existing.id) }}.
        <UButton size="xs" color="neutral" variant="outline" label="Show it" @click="store.select(existing.id)" />
      </div>
      <div v-else class="flex flex-wrap items-center gap-1" role="group" :aria-label="store.candidate ? 'Add to' : 'Move to'">
        <span class="mr-1 text-sm text-muted">{{ store.candidate ? 'Add to' : 'Move to' }}</span>
        <UButton
          v-for="tier in store.list.tiers"
          :key="tier.id"
          size="xs"
          :variant="item && location?.container === tier.id ? 'solid' : 'outline'"
          color="neutral"
          :label="tier.label || '(unnamed)'"
          :data-move-to="tier.id"
          @click="item ? store.moveItem(item.id, tier.id) : add(tier.id)"
        />
        <UButton
          size="xs"
          :variant="item && location?.container === null ? 'solid' : 'outline'"
          color="neutral"
          label="Unranked"
          data-move-to="unranked"
          @click="item ? store.moveItem(item.id, null) : add(null)"
        />
        <UButton
          v-if="item"
          size="xs"
          color="error"
          variant="ghost"
          icon="i-lucide-trash-2"
          label="Remove"
          class="ml-auto"
          @click="store.removeItem(item.id)"
        />
      </div>
    </div>
  </section>
</template>
