<script setup lang="ts">
import { SOURCES, sourceNames } from '#shared/utils/sources'
import { plural } from '#shared/utils/text'
import type { MalEntry } from '~/utils/import/malXml'
import { parseMalExport, readMalFile } from '~/utils/import/malXml'
import { IMPORT_STATUSES, planImport, type ImportEntry, type ImportStatus, type Placement } from '~/utils/import/plan'
import { aniListTypeOf, fetchAniListEntries, importErrorMessage, MAL_SOURCES, resolveMalEntries, type ImportProgress, type UncoveredWork } from '~/utils/import/sources'
import { CATEGORY_LABELS } from '~/utils/tierPresets'

const open = defineModel<boolean>('open', { required: true })
const store = useTierlistStore()
const toast = useToast()

/** Une liste lue : les œuvres trouvées, et celles qui ne seront pas importées. */
interface FoundWorks {
  origin: string
  entries: ImportEntry[]
  uncovered: UncoveredWork[]
  missing: MalEntry[]
}

const source = ref<'anilist' | 'mal'>('anilist')
const userName = ref('')
const file = ref<File | null>(null)
const loading = ref(false)
const progress = ref<ImportProgress>({ done: 0 })
const error = ref<string | null>(null)
/** Une fois la liste lue, la fenêtre passe à la revue. */
const found = shallowRef<FoundWorks | null>(null)
let controller: AbortController | undefined

const kind = computed(() => store.list.category === 'anime' ? 'anime' : 'manga')
const statuses = ref<ImportStatus[]>([])
const placement = ref<Placement>('unranked')
const plan = computed(() => planImport(store.list, found.value?.entries ?? [], { statuses: statuses.value, placement: placement.value }))
const canLoad = computed(() => source.value === 'anilist' ? userName.value.trim().length >= 2 : !!file.value)

function reset() {
  controller?.abort()
  loading.value = false
  error.value = null
  found.value = null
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

function report(value: ImportProgress) {
  progress.value = value
}

async function readAniList(signal: AbortSignal): Promise<FoundWorks> {
  const name = userName.value.trim()
  const list = await fetchAniListEntries(name, aniListTypeOf(kind.value), report, signal)
  return { ...list, missing: [], origin: `${name}’s AniList list` }
}

async function readMalExport(signal: AbortSignal): Promise<FoundWorks> {
  if (!file.value) throw new Error('Choose your MyAnimeList export file first.')
  const exported = parseMalExport(await readMalFile(file.value))
  if (exported.kind !== kind.value) {
    throw new Error(`This is ${exported.kind === 'anime' ? 'an anime' : 'a manga'} list, and this tierlist ranks ${CATEGORY_LABELS[store.list.category].toLowerCase()}. Export your ${kind.value} list instead.`)
  }
  return { ...await resolveMalEntries(kind.value, exported.entries, report, signal), origin: 'your MyAnimeList export' }
}

async function load() {
  reset()
  const { signal } = controller = new AbortController()
  progress.value = { done: 0 }
  loading.value = true
  try {
    const works = await (source.value === 'anilist' ? readAniList(signal) : readMalExport(signal))
    if (!signal.aborted) found.value = works
  }
  catch (cause) {
    if (!signal.aborted) error.value = importErrorMessage(cause, source.value === 'anilist' ? userName.value.trim() : undefined)
  }
  finally {
    if (!signal.aborted) loading.value = false
  }
}

function confirm() {
  const added = store.importAdditions(plan.value.additions)
  open.value = false
  toast.add({ title: `${plural(added, 'work')} imported`, color: 'success', icon: 'i-lucide-check' })
}
</script>

<template>
  <UModal
    v-model:open="open"
    title="Import a list"
    :description="`Add the ${CATEGORY_LABELS[store.list.category].toLowerCase()} of your AniList or MyAnimeList list to this tierlist.`"
  >
    <template #body>
      <ImportReview v-if="found" v-bind="found" v-model:statuses="statuses" v-model:placement="placement" :kind="kind" :plan="plan" />

      <form v-else id="import-form" class="space-y-4" @submit.prevent="load">
        <URadioGroup
          v-model="source"
          :items="[{ label: 'AniList', value: 'anilist' }, { label: 'MyAnimeList', value: 'mal' }]"
          orientation="horizontal"
          legend="Import from"
          :disabled="loading"
        />
        <UFormField v-if="source === 'anilist'" label="AniList username" help="Only public lists can be read; no sign-in is needed.">
          <UInput id="anilist-user" v-model="userName" :maxlength="40" autocomplete="off" placeholder="username" class="w-full" :disabled="loading" />
        </UFormField>
        <UFormField v-else label="Export file (.xml or .xml.gz)">
          <input
            id="mal-file"
            type="file"
            accept=".xml,.gz,application/xml,text/xml,application/gzip"
            aria-label="Export file (.xml or .xml.gz)"
            class="block w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-elevated file:px-3 file:py-1.5 file:text-sm"
            :disabled="loading"
            @change="onFile"
          >
          <template #help>
            On MyAnimeList, open
            <ULink to="https://myanimelist.net/panel.php?go=export" target="_blank" class="text-primary">Export lists</ULink>,
            export your {{ kind }} list and choose the downloaded file. The works are found on AniList, then {{ sourceNames(MAL_SOURCES[kind].slice(1)) }}.
          </template>
        </UFormField>

        <UAlert v-if="error" id="import-error" color="error" variant="subtle" icon="i-lucide-circle-alert" :description="error" />
        <p v-if="loading" class="flex items-center gap-2 text-sm text-muted" role="status">
          <UIcon name="i-lucide-loader-circle" class="size-4 animate-spin" />
          <template v-if="progress.waiting">
            {{ SOURCES[progress.stage ?? 'anilist'].name }} asks to slow down: resuming in {{ progress.waiting }} s…
          </template>
          <template v-else-if="progress.stage">
            {{ progress.done }} / {{ progress.total }} found. Looking for the others on {{ SOURCES[progress.stage].name }}…
          </template>
          <template v-else-if="progress.total">
            Finding the works on AniList: {{ progress.done }} / {{ progress.total }}
          </template>
          <template v-else>
            Reading the list… {{ progress.done ? `${progress.done} works` : '' }}
          </template>
        </p>
      </form>
    </template>

    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton v-if="found" label="Back" color="neutral" variant="ghost" class="mr-auto" @click="reset" />
        <UButton label="Cancel" color="neutral" variant="ghost" @click="open = false" />
        <UButton
          v-if="!found"
          type="submit"
          form="import-form"
          label="Read the list"
          icon="i-lucide-download"
          :loading="loading"
          :disabled="!canLoad"
        />
        <UButton
          v-else
          id="import-confirm"
          :label="`Add ${plural(plan.additions.length, 'work')}`"
          icon="i-lucide-plus"
          :disabled="!plan.additions.length"
          @click="confirm"
        />
      </div>
    </template>
  </UModal>
</template>
