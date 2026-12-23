<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import { plural } from '#shared/utils/text'
import type { ListSummary } from '~/utils/library'
import { CATEGORY_LABELS } from '~/utils/tierPresets'

const props = defineProps<{ summary: ListSummary }>()
const emit = defineEmits<{ rename: [], duplicate: [], export: [], delete: [] }>()

const updated = useTimeAgo(() => props.summary.updatedAt)
const menu = computed<DropdownMenuItem[][]>(() => [
  [
    { 'label': 'Rename', 'icon': 'i-lucide-pencil', 'data-action': 'rename', 'onSelect': () => emit('rename') },
    { 'label': 'Duplicate', 'icon': 'i-lucide-copy', 'data-action': 'duplicate', 'onSelect': () => emit('duplicate') },
    { 'label': 'Export file (.json)', 'icon': 'i-lucide-file-down', 'data-action': 'export', 'onSelect': () => emit('export') },
  ],
  [{ 'label': 'Delete', 'icon': 'i-lucide-trash-2', 'color': 'error', 'data-action': 'delete', 'onSelect': () => emit('delete') }],
])
</script>

<template>
  <article class="group relative flex flex-col overflow-hidden rounded-lg border border-default bg-default transition hover:border-accented" :data-list-id="summary.id">
    <div class="flex h-28 overflow-hidden bg-elevated" aria-hidden="true">
      <div class="flex w-2 shrink-0 flex-col">
        <span v-for="(color, index) in summary.tierColors" :key="index" class="flex-1" :style="{ backgroundColor: color }" />
      </div>
      <CoverImage
        v-for="cover in summary.covers"
        :key="cover"
        :url="cover"
        loading="lazy"
        class="h-full min-w-0 flex-1 object-cover"
      />
    </div>
    <div class="flex flex-1 items-start gap-2 p-3">
      <div class="min-w-0 flex-1 space-y-1">
        <h3 class="truncate font-semibold">
          <NuxtLink :to="`/lists/${summary.id}`" class="outline-none after:absolute after:inset-0 focus-visible:underline">
            {{ summary.title }}
          </NuxtLink>
        </h3>
        <p class="text-xs text-muted">
          {{ CATEGORY_LABELS[summary.category] }}
        </p>
        <p class="text-xs text-muted">
          {{ plural(summary.itemCount, 'work') }} · {{ summary.rankedCount }} ranked · updated {{ updated }}
        </p>
      </div>
      <UDropdownMenu :items="menu" :content="{ align: 'end' }">
        <UButton icon="i-lucide-ellipsis-vertical" color="neutral" variant="ghost" size="sm" class="relative z-10" data-action="menu" :aria-label="`Actions for ${summary.title}`" />
      </UDropdownMenu>
    </div>
  </article>
</template>
