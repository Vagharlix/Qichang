<script setup lang="ts">
import type { SearchResult } from '#shared/types/search'
import { VueDraggable } from 'vue-draggable-plus'
import { ITEM_DRAG_OPTIONS } from '~/utils/dragOptions'
import { PROVIDER_NAMES } from '~/utils/providers'
import { createWorkIndex } from '~/utils/search/merge'
import { sourcesFor } from '~/utils/search/sources'
import { CATEGORY_LABELS } from '~/utils/tierPresets'

const store = useTierlistStore()
const category = computed(() => store.list.category)
const search = useWorkSearch(category)
const { terms, results, searchedTerms, errors, loading } = search
const input = useTemplateRef<{ inputRef: HTMLInputElement | null }>('input')

defineShortcuts({ '/': () => input.value?.inputRef?.focus() })

const placeholder = computed(() => `Search ${CATEGORY_LABELS[category.value].toLowerCase()}…`)

/** Works of the list, to mark the results already in it (decision Q12). */
const index = computed(() => createWorkIndex(Object.values(store.list.items), item => item.media))
const inList = computed(() => new Set(results.value.filter(result => index.value.find(result))))

function joinNames(names: string[]): string {
  return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`
}
const sourceNames = computed(() => joinNames(sourcesFor(category.value).map(source => PROVIDER_NAMES[source])))
const pendingNames = computed(() => joinNames(search.pendingSources.value.map(source => PROVIDER_NAMES[source])))

/** Result cards are copied, not moved, into tiers: the drop receives a placeholder id. */
const dragOptions = {
  ...ITEM_DRAG_OPTIONS,
  group: { name: 'items', pull: 'clone', put: false },
  sort: false,
  filter: '.is-in-list',
  preventOnFilter: false,
} as const

/** Last resort, once a search came back: add the work by hand. */
const manualOpen = ref(false)

function clone(result: SearchResult): string {
  return store.dragResult(result)
}

function onEscape() {
  if (terms.value) search.clear()
  else input.value?.inputRef?.blur()
}
</script>

<template>
  <section id="search" aria-label="Search" class="space-y-2">
    <UInput
      id="search-terms"
      ref="input"
      v-model="terms"
      type="search"
      icon="i-lucide-search"
      :placeholder="placeholder"
      :loading="loading"
      :maxlength="100"
      size="lg"
      class="w-full"
      aria-label="Search for a work to add"
      autocomplete="off"
      @keydown.enter.prevent="search.run()"
      @keydown.esc="onEscape"
    >
      <template #trailing>
        <UButton v-if="terms" icon="i-lucide-x" color="neutral" variant="link" size="sm" aria-label="Clear search" @click="search.clear()" />
        <UKbd v-else value="/" class="hidden sm:inline-flex" />
      </template>
    </UInput>

    <div v-if="searchedTerms || loading || errors.length" class="space-y-2">
      <p class="text-xs text-muted" role="status">
        <template v-if="loading">
          Searching {{ pendingNames }}…
        </template>
        <template v-else-if="results.length">
          {{ results.length }} result{{ results.length > 1 ? 's' : '' }} from {{ sourceNames }}.
          Drag a cover into a tier, or select it to read its summary and add it.
        </template>
        <template v-else-if="searchedTerms && !errors.length">
          Nothing found for “{{ searchedTerms }}”. Try another title: English, romaji or the original one.
        </template>
      </p>
      <p v-for="error in errors" :key="error" class="text-xs text-warning" role="alert">
        {{ error }}
      </p>

      <VueDraggable
        v-if="results.length"
        id="search-results"
        :model-value="results"
        v-bind="dragOptions"
        :clone="clone"
        class="flex max-h-[19rem] flex-wrap content-start gap-1 overflow-y-auto rounded-md border border-default p-1"
        role="group"
        aria-label="Search results"
      >
        <SearchResultCard
          v-for="result in results"
          :key="`${result.ref.provider}:${result.ref.id}`"
          :result="result"
          :in-list="inList.has(result)"
        />
      </VueDraggable>

      <p v-if="searchedTerms && !loading" class="text-xs text-muted">
        {{ results.length ? 'Not in the results?' : 'Still nothing?' }}
        <UButton id="add-by-hand" label="Add it by hand" color="neutral" variant="link" size="xs" class="p-0 align-baseline text-xs underline" @click="manualOpen = true" />
      </p>
    </div>
    <SearchManualAddModal v-model:open="manualOpen" :initial-title="searchedTerms" />
  </section>
</template>
