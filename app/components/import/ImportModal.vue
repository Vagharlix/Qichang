<script setup lang="ts">
import type { MalEntry } from '~/utils/import/malXml'
import { parseMalExport, readMalFile } from '~/utils/import/malXml'
import { IMPORT_STATUSES, otherCategoriesText, planImport, type ImportEntry, type ImportStatus, type Placement } from '~/utils/import/plan'
import { aniListTypeOf, fetchAniListEntries, importErrorMessage, resolveMalEntries, type ImportProgress, type UncoveredWork } from '~/utils/import/sources'
import { sourceUrl } from '~/utils/providers'
import { CATEGORY_LABELS } from '~/utils/tierPresets'

const open = defineModel<boolean>('open', { required: true })
const store = useTierlistStore()
const toast = useToast()

type Source = 'anilist' | 'mal'
const source = ref<Source>('anilist')
const userName = ref('')
const file = ref<File | null>(null)
const phase = ref<'choose' | 'loading' | 'review'>('choose')
const progress = ref<ImportProgress>({ done: 0 })
const error = ref<string | null>(null)
const entries = shallowRef<ImportEntry[]>([])
const missing = shallowRef<MalEntry[]>([])
const uncovered = shallowRef<UncoveredWork[]>([])
const origin = ref('')
let controller: AbortController | undefined

const isAnime = computed(() => store.list.category === 'anime')
const statuses = ref<ImportStatus[]>([])
const placement = ref<Placement>('unranked')

const STATUS_LABELS = computed<Record<ImportStatus, string>>(() => ({
  completed: 'Completed',
  current: isAnime.value ? 'Watching' : 'Reading',
  paused: 'Paused',
  dropped: 'Dropped',
  planning: isAnime.value ? 'Plan to watch' : 'Plan to read',
}))

const plan = computed(() => planImport(store.list, entries.value, { statuses: statuses.value, placement: placement.value }))
const statusItems = computed(() => IMPORT_STATUSES
  .filter(status => plan.value.counts.byStatus[status] > 0)
  .map(status => ({ 'value': status, 'data-status': status, 'label': `${STATUS_LABELS.value[status]} (${plan.value.counts.byStatus[status]})` })))
const foundCount = computed(() => plan.value.counts.total + uncovered.value.length)
const missingWorks = computed(() => missing.value.map(entry => ({
  title: entry.title,
  url: sourceUrl({ provider: 'mal', id: entry.malId }, isAnime.value ? 'anime' : 'manga'),
})))
const musicVideos = computed(() => uncovered.value.filter(work => work.reason === 'music'))
const foreignComics = computed(() => uncovered.value.filter(work => work.reason === 'region'))
const doujinshi = computed(() => uncovered.value.filter(work => work.reason === 'doujinshi'))
/** Sources a MyAnimeList export is resolved through (MangaUpdates knows no anime). */
const malSources = computed(() => isAnime.value ? 'AniList or Kitsu' : 'AniList, Kitsu or MangaUpdates')
const otherCategoriesLine = computed(() => {
  const count = plan.value.counts.otherCategory
  const one = count === 1
  const several = Object.keys(plan.value.counts.otherCategories).length > 1
  return `${count} ${one ? 'belongs' : 'belong'} to ${several ? 'other categories' : 'another category'} and ${one ? 'is' : 'are'} left out: `
    + `${otherCategoriesText(plan.value.counts.otherCategories)}. To add ${one ? 'it' : 'them'}, import the list from a tierlist of that category.`
})

/** Scores of MyAnimeList (and of 10-point AniList users) read better out of 10. */
const tenPoint = computed(() => entries.value.every(entry => !entry.score || entry.score % 10 === 0))

/** Scores of a band, on the scale the user scores with ("—" when none can fall in it). */
function rangeText(min: number, max: number): string {
  const [low, high] = tenPoint.value ? [Math.ceil(min / 10), Math.floor(max / 10)] : [min, max]
  if (low > high) return '—'
  return low === high ? String(low) : `${low}–${high}`
}

function reset() {
  controller?.abort()
  phase.value = 'choose'
  error.value = null
  entries.value = []
  missing.value = []
  uncovered.value = []
  progress.value = { done: 0 }
  placement.value = 'unranked'
  statuses.value = IMPORT_STATUSES.filter(status => status !== 'planning')
}

watch(open, (isOpen) => {
  if (isOpen) reset()
  else controller?.abort()
})

function onFile(event: Event) {
  file.value = (event.target as HTMLInputElement).files?.[0] ?? null
}

async function load() {
  controller?.abort()
  const current = new AbortController()
  controller = current
  error.value = null
  progress.value = { done: 0 }
  phase.value = 'loading'
  try {
    if (source.value === 'anilist') {
      const name = userName.value.trim()
      const fetched = await fetchAniListEntries(name, aniListTypeOf(store.list.category), p => (progress.value = p), current.signal)
      entries.value = fetched.entries
      uncovered.value = fetched.uncovered
      missing.value = []
      origin.value = `${name}’s AniList list`
    }
    else {
      if (!file.value) throw new Error('Choose your MyAnimeList export file first.')
      const exported = parseMalExport(await readMalFile(file.value))
      if ((exported.kind === 'anime') !== isAnime.value) {
        throw new Error(`This is ${exported.kind === 'anime' ? 'an anime' : 'a manga'} list, and this tierlist ranks ${CATEGORY_LABELS[store.list.category].toLowerCase()}. Export your ${isAnime.value ? 'anime' : 'manga'} list instead.`)
      }
      const resolved = await resolveMalEntries(exported.kind, exported.entries, p => (progress.value = p), current.signal)
      entries.value = resolved.entries
      missing.value = resolved.missing
      uncovered.value = resolved.uncovered
      origin.value = 'your MyAnimeList export'
    }
    if (current.signal.aborted) return
    phase.value = 'review'
  }
  catch (cause) {
    if (current.signal.aborted) return
    error.value = importErrorMessage(cause, source.value === 'anilist' ? userName.value.trim() : undefined)
    phase.value = 'choose'
  }
}

function confirm() {
  const added = store.importAdditions(plan.value.additions)
  open.value = false
  toast.add({ title: `${added} ${added === 1 ? 'work' : 'works'} imported`, color: 'success', icon: 'i-lucide-check' })
}

const canLoad = computed(() => source.value === 'anilist' ? userName.value.trim().length >= 2 : !!file.value)
</script>

<template>
  <UModal
    v-model:open="open"
    title="Import a list"
    :description="`Add the ${CATEGORY_LABELS[store.list.category].toLowerCase()} of your AniList or MyAnimeList list to this tierlist.`"
  >
    <template #body>
      <form v-if="phase !== 'review'" id="import-form" class="space-y-4" @submit.prevent="load">
        <URadioGroup
          v-model="source"
          :items="[{ label: 'AniList', value: 'anilist' }, { label: 'MyAnimeList', value: 'mal' }]"
          orientation="horizontal"
          legend="Import from"
          :disabled="phase === 'loading'"
        />
        <UFormField v-if="source === 'anilist'" label="AniList username" help="Only public lists can be read; no sign-in is needed.">
          <UInput id="anilist-user" v-model="userName" :maxlength="40" autocomplete="off" placeholder="username" class="w-full" :disabled="phase === 'loading'" />
        </UFormField>
        <UFormField v-else label="Export file (.xml or .xml.gz)">
          <input
            id="mal-file"
            type="file"
            accept=".xml,.gz,application/xml,text/xml,application/gzip"
            aria-label="Export file (.xml or .xml.gz)"
            class="block w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-elevated file:px-3 file:py-1.5 file:text-sm"
            :disabled="phase === 'loading'"
            @change="onFile"
          >
          <template #help>
            On MyAnimeList, open
            <ULink to="https://myanimelist.net/panel.php?go=export" target="_blank" class="text-primary">Export lists</ULink>,
            export your {{ isAnime ? 'anime' : 'manga' }} list and choose the downloaded file. The works are found on AniList, then {{ isAnime ? 'Kitsu' : 'Kitsu and MangaUpdates' }}.
          </template>
        </UFormField>

        <UAlert v-if="error" id="import-error" color="error" variant="subtle" icon="i-lucide-circle-alert" :description="error" />
        <p v-if="phase === 'loading'" class="flex items-center gap-2 text-sm text-muted" role="status">
          <UIcon name="i-lucide-loader-circle" class="size-4 animate-spin" />
          <template v-if="progress.waiting">
            {{ progress.stage === 'mangaupdates' ? 'MangaUpdates' : 'AniList' }} asks to slow down: resuming in {{ progress.waiting }} s…
          </template>
          <template v-else-if="progress.stage">
            {{ progress.done }} / {{ progress.total }} found. Looking for the others on {{ progress.stage === 'kitsu' ? 'Kitsu' : 'MangaUpdates' }}…
          </template>
          <template v-else-if="progress.total">
            Finding the works on AniList: {{ progress.done }} / {{ progress.total }}
          </template>
          <template v-else>
            Reading the list… {{ progress.done ? `${progress.done} works` : '' }}
          </template>
        </p>
      </form>

      <div v-else id="import-review" class="space-y-4">
        <div class="space-y-1 text-sm">
          <p>
            Found <strong id="import-found">{{ foundCount }}</strong> {{ foundCount === 1 ? 'work' : 'works' }} in {{ origin }}.
          </p>
          <p v-if="plan.counts.otherCategory" class="text-muted" data-left-out="category">
            {{ otherCategoriesLine }}
          </p>
          <p v-if="musicVideos.length" class="text-muted" data-left-out="music">
            {{ musicVideos.length === 1 ? '1 is a music video' : `${musicVideos.length} are music videos` }}, which tierlists leave out:
            <ImportWorkLinks :works="musicVideos" />.
          </p>
          <p v-if="foreignComics.length" class="text-muted" data-left-out="region">
            {{ foreignComics.length === 1 ? '1 is a comic' : `${foreignComics.length} are comics` }} from outside East Asia, which tierlists leave out:
            <ImportWorkLinks :works="foreignComics" />.
          </p>
          <p v-if="doujinshi.length" class="text-muted" data-left-out="doujinshi">
            {{ doujinshi.length === 1 ? '1 is a doujinshi' : `${doujinshi.length} are doujinshi` }}, which tierlists leave out:
            <ImportWorkLinks :works="doujinshi" />.
          </p>
          <p v-if="missing.length" class="text-muted" data-left-out="missing">
            {{ missing.length }} could not be found on {{ malSources }}:
            <ImportWorkLinks :works="missingWorks" />.
          </p>
          <p v-if="plan.counts.alreadyInList" class="text-muted" data-left-out="in-list">
            {{ plan.counts.alreadyInList }} already in this tierlist are skipped.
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
          <p v-if="plan.counts.unscored" id="import-unscored" class="text-muted">
            {{ plan.counts.unscored }} without a score go to Unranked.
          </p>
        </div>
      </div>
    </template>

    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton v-if="phase === 'review'" label="Back" color="neutral" variant="ghost" class="mr-auto" @click="reset" />
        <UButton label="Cancel" color="neutral" variant="ghost" @click="open = false" />
        <UButton
          v-if="phase !== 'review'"
          type="submit"
          form="import-form"
          label="Read the list"
          icon="i-lucide-download"
          :loading="phase === 'loading'"
          :disabled="!canLoad"
        />
        <UButton
          v-else
          id="import-confirm"
          :label="`Add ${plan.additions.length} ${plan.additions.length === 1 ? 'work' : 'works'}`"
          icon="i-lucide-plus"
          :disabled="!plan.additions.length"
          @click="confirm"
        />
      </div>
    </template>
  </UModal>
</template>
