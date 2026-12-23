<script setup lang="ts">
import type { UncoveredReason } from '#shared/types/search'
import { sourceNames, sourceUrl } from '#shared/utils/sources'
import type { MalEntry } from '~/utils/import/malXml'
import { IMPORT_STATUSES, otherCategoriesText, type ImportEntry, type ImportPlan, type ImportStatus, type Placement } from '~/utils/import/plan'
import { MAL_SOURCES, type UncoveredWork } from '~/utils/import/sources'

/** Revue d'un import : ce qui a été trouvé, ce qui est laissé de côté et pourquoi, où placer le reste. */
const props = defineProps<{
  kind: 'anime' | 'manga'
  /** La liste lue, telle que nommée à l'utilisateur. */
  origin: string
  entries: ImportEntry[]
  uncovered: UncoveredWork[]
  missing: MalEntry[]
  plan: ImportPlan
}>()
const statuses = defineModel<ImportStatus[]>('statuses', { required: true })
const placement = defineModel<Placement>('placement', { required: true })

const counts = computed(() => props.plan.counts)
const foundCount = computed(() => counts.value.total + props.uncovered.length)
const otherCategoriesLine = computed(() => {
  const count = counts.value.otherCategory
  const one = count === 1
  const several = Object.keys(counts.value.otherCategories).length > 1
  return `${count} ${one ? 'belongs' : 'belong'} to ${several ? 'other categories' : 'another category'} and ${one ? 'is' : 'are'} left out: `
    + `${otherCategoriesText(counts.value.otherCategories)}. To add ${one ? 'it' : 'them'}, import the list from a tierlist of that category.`
})

/** Une œuvre, plusieurs œuvres. */
const REASON_LABELS: Record<UncoveredReason, [string, string]> = {
  music: ['a music video', 'music videos'],
  region: ['a comic from outside East Asia', 'comics from outside East Asia'],
  doujinshi: ['a doujinshi', 'doujinshi'],
}
const uncoveredLines = computed(() => (Object.keys(REASON_LABELS) as UncoveredReason[]).flatMap((reason) => {
  const works = props.uncovered.filter(work => work.reason === reason)
  if (!works.length) return []
  const [one, many] = REASON_LABELS[reason]
  return { reason, works, text: works.length === 1 ? `1 is ${one}` : `${works.length} are ${many}` }
}))
const missingWorks = computed(() => props.missing.map(entry => ({
  title: entry.title,
  url: sourceUrl({ provider: 'mal', id: entry.malId }, props.kind),
})))

const STATUS_LABELS = computed<Record<ImportStatus, string>>(() => ({
  completed: 'Completed',
  current: props.kind === 'anime' ? 'Watching' : 'Reading',
  paused: 'Paused',
  dropped: 'Dropped',
  planning: props.kind === 'anime' ? 'Plan to watch' : 'Plan to read',
}))
const statusItems = computed(() => IMPORT_STATUSES
  .filter(status => counts.value.byStatus[status] > 0)
  .map(status => ({ 'value': status, 'data-status': status, 'label': `${STATUS_LABELS.value[status]} (${counts.value.byStatus[status]})` })))

/** Les notes de MyAnimeList (et des utilisateurs d'AniList qui notent sur 10) se lisent mieux sur 10. */
const tenPoint = computed(() => props.entries.every(entry => !entry.score || entry.score % 10 === 0))

/** Notes d'un tier, sur l'échelle de l'utilisateur (« — » quand aucune ne peut y tomber). */
function rangeText(min: number, max: number): string {
  const [low, high] = tenPoint.value ? [Math.ceil(min / 10), Math.floor(max / 10)] : [min, max]
  if (low > high) return '—'
  return low === high ? String(low) : `${low}–${high}`
}
</script>

<template>
  <div id="import-review" class="space-y-4">
    <div class="space-y-1 text-sm">
      <p>
        Found <strong id="import-found">{{ foundCount }}</strong> {{ foundCount === 1 ? 'work' : 'works' }} in {{ origin }}.
      </p>
      <p v-if="counts.otherCategory" class="text-muted" data-left-out="category">
        {{ otherCategoriesLine }}
      </p>
      <p v-for="line in uncoveredLines" :key="line.reason" class="text-muted" :data-left-out="line.reason">
        {{ line.text }}, which tierlists leave out:
        <ImportWorkLinks :works="line.works" />.
      </p>
      <p v-if="missing.length" class="text-muted" data-left-out="missing">
        {{ missing.length }} could not be found on {{ sourceNames(MAL_SOURCES[kind], 'or') }}:
        <ImportWorkLinks :works="missingWorks" />.
      </p>
      <p v-if="counts.alreadyInList" class="text-muted" data-left-out="in-list">
        {{ counts.alreadyInList }} already in this tierlist are skipped.
      </p>
    </div>

    <UCheckboxGroup v-if="statusItems.length" v-model="statuses" :items="statusItems" legend="Include" orientation="horizontal" :ui="{ fieldset: 'flex-wrap gap-x-4 gap-y-1' }" />

    <URadioGroup
      v-model="placement"
      legend="Place them"
      variant="card"
      :items="[
        { value: 'unranked', label: 'In Unranked', description: 'You rank them yourself.' },
        { value: 'score', label: 'In tiers, by score', description: 'Your score range is split between the tiers.' },
      ]"
    />

    <div v-if="placement === 'score'" class="space-y-1 text-sm">
      <table v-if="plan.bands.length" class="w-full">
        <thead class="text-left text-xs text-muted">
          <tr>
            <th class="py-1 font-normal">
              Tier
            </th>
            <th class="py-1 font-normal">
              Score{{ tenPoint ? ' (out of 10)' : ' (out of 100)' }}
            </th>
            <th class="py-1 text-right font-normal">
              Works
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="band in plan.bands" :key="band.tierId" class="border-t border-default">
            <td class="py-1 font-medium">
              {{ band.label || '(unnamed)' }}
            </td>
            <td class="py-1">
              {{ rangeText(band.min, band.max) }}
            </td>
            <td class="py-1 text-right">
              {{ band.count }}
            </td>
          </tr>
        </tbody>
      </table>
      <p v-if="counts.unscored" id="import-unscored" class="text-muted">
        {{ counts.unscored }} without a score go to Unranked.
      </p>
    </div>
  </div>
</template>
