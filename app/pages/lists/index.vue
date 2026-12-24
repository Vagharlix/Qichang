<script setup lang="ts">
import type { Category } from '#shared/types/tierlist'
import { createBackup, isBackup, restoreBackup, restoreSummary } from '~/utils/backup'
import { downloadBackup, downloadListJson, readJsonFile } from '~/utils/exportFile'
import { useDb } from '~/utils/db'
import { pruneDetails } from '~/utils/details'
import { createList, createSampleList, deleteList, duplicateList, importList, renameList, type ListSummary } from '~/utils/library'

useHead({ title: 'My tierlists · TierMaker' })

const { lists, error } = useLibrary()
const toast = useToast()
const db = useDb()

const newListOpen = ref(false)
const renaming = ref<ListSummary | null>(null)
const renameValue = ref('')
const deleting = ref<ListSummary | null>(null)
const fileInput = useTemplateRef<HTMLInputElement>('fileInput')

onMounted(() => void pruneDetails())

function fail(title: string, cause: unknown) {
  toast.add({ title, description: cause instanceof Error ? cause.message : String(cause), color: 'error' })
}

async function create(category: Category, title: string) {
  try {
    const list = await createList(db, category, title)
    newListOpen.value = false
    await navigateTo(`/lists/${list.id}`)
  }
  catch (cause) {
    fail('Could not create the list', cause)
  }
}

async function createSample() {
  try {
    const list = await createSampleList(db)
    await navigateTo(`/lists/${list.id}`)
  }
  catch (cause) {
    fail('Could not create the sample', cause)
  }
}

function startRename(summary: ListSummary) {
  renaming.value = summary
  renameValue.value = summary.title
}

async function confirmRename() {
  if (!renaming.value) return
  await renameList(db, renaming.value.id, renameValue.value).catch(cause => fail('Could not rename the list', cause))
  renaming.value = null
}

async function duplicate(summary: ListSummary) {
  await duplicateList(db, summary.id).catch(cause => fail('Could not duplicate the list', cause))
}

async function exportJson(summary: ListSummary) {
  const list = await db.lists.get(summary.id)
  if (list) downloadListJson(list)
}

async function backUp() {
  try {
    downloadBackup(await createBackup(db))
  }
  catch (cause) {
    fail('Could not back up the lists', cause)
  }
}

async function confirmDelete() {
  if (!deleting.value) return
  const { id, title } = deleting.value
  deleting.value = null
  try {
    await deleteList(db, id)
    toast.add({ title: `“${title}” deleted`, color: 'neutral' })
  }
  catch (cause) {
    fail('Could not delete the list', cause)
  }
}

async function restore(data: unknown) {
  const result = await restoreBackup(db, data)
  if (!result.ok) {
    toast.add({ title: 'This backup cannot be restored', description: result.error, color: 'error' })
    return
  }
  const color = result.unreadable.length ? 'warning' : result.added ? 'success' : 'neutral'
  const summary = restoreSummary(result)
  // Le temps de lire les titres cités.
  toast.add({ ...summary, color, duration: summary.description ? 15_000 : undefined })
}

async function importFile(file: File) {
  try {
    const data = await readJsonFile(file)
    if (isBackup(data)) {
      await restore(data)
      return
    }
    const result = await importList(db, data)
    if (!result.ok) {
      toast.add({ title: 'This file is not a TierMaker list', description: result.error, color: 'error' })
      return
    }
    toast.add({
      title: `“${result.list.title}” imported`,
      description: result.repaired.length ? 'Some inconsistent entries were fixed.' : undefined,
      color: 'success',
      actions: [{ label: 'Open it', to: `/lists/${result.list.id}`, color: 'neutral', variant: 'outline' }],
    })
  }
  catch (cause) {
    fail('Import failed', cause)
  }
}

function onFileChosen(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (file) void importFile(file)
}

// Le fichier d'une tierlist reçu d'un ami peut aussi être déposé n'importe où sur la page.
const dropZone = useTemplateRef<HTMLElement>('dropZone')
const { isOverDropZone } = useDropZone(dropZone, {
  onDrop: (files) => {
    for (const file of files ?? []) void importFile(file)
  },
})
</script>

<template>
  <div>
    <AppHeader />
    <main
      ref="dropZone"
      class="mx-auto max-w-5xl space-y-6 rounded-lg px-4 py-6 outline-2 outline-offset-4 outline-transparent"
      :class="isOverDropZone && 'outline-dashed outline-primary'"
    >
      <div class="flex flex-wrap items-center gap-2">
        <h1 class="mr-auto text-2xl font-bold">
          My tierlists
        </h1>
        <UButton v-if="lists?.length" id="back-up" label="Back up all" icon="i-lucide-archive" color="neutral" variant="outline" @click="backUp" />
        <UButton label="Import file" icon="i-lucide-file-up" color="neutral" variant="outline" @click="fileInput?.click()" />
        <UButton id="new-list" label="New tierlist" icon="i-lucide-plus" @click="newListOpen = true" />
        <input id="import-json" ref="fileInput" type="file" accept=".json,application/json" class="hidden" aria-label="Tierlist file" @change="onFileChosen">
      </div>
      <p class="-mt-4 text-sm text-muted">
        Received a tierlist file (.json), or have a backup? Open it with <strong class="font-medium">Import file</strong>, or drop it on this page.
      </p>

      <UAlert
        v-if="error"
        color="error"
        variant="subtle"
        icon="i-lucide-hard-drive"
        title="Your browser does not let this site store data"
        description="Lists are kept in your browser (IndexedDB). Private windows or strict privacy settings can block it; try a normal window."
      />

      <div v-else-if="lists === null" class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <USkeleton v-for="n in 3" :key="n" class="h-48" />
      </div>

      <div v-else-if="!lists.length" class="space-y-4 rounded-lg border border-dashed border-accented p-8 text-center">
        <p class="text-lg font-semibold">
          No tierlist yet
        </p>
        <p class="text-muted">
          Create one, import your AniList or MyAnimeList list into it, or open a ready-made sample to see how it works.
        </p>
        <div class="flex flex-wrap justify-center gap-2">
          <UButton label="New tierlist" icon="i-lucide-plus" @click="newListOpen = true" />
          <UButton id="try-sample" label="Try the sample" icon="i-lucide-flask-conical" color="neutral" variant="outline" @click="createSample" />
        </div>
      </div>

      <div v-else class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <LibraryCard
          v-for="summary in lists"
          :key="summary.id"
          :summary="summary"
          @rename="startRename(summary)"
          @duplicate="duplicate(summary)"
          @export="exportJson(summary)"
          @delete="deleting = summary"
        />
      </div>

      <p class="text-sm text-muted">
        Your lists are saved in this browser only. <strong class="font-medium">Back up all</strong> puts them in one file, to keep a copy or move them to another computer. Opening it adds the missing lists and never replaces one.
      </p>
    </main>

    <LibraryNewListModal v-model:open="newListOpen" @create="create" />

    <UModal :open="!!renaming" title="Rename" @update:open="value => !value && (renaming = null)">
      <template #body>
        <form id="rename-form" @submit.prevent="confirmRename">
          <UInput id="rename-title" v-model="renameValue" :maxlength="200" aria-label="Title" class="w-full" autofocus />
        </form>
      </template>
      <template #footer>
        <div class="flex w-full justify-end gap-2">
          <UButton label="Cancel" color="neutral" variant="ghost" @click="renaming = null" />
          <UButton type="submit" form="rename-form" label="Rename" />
        </div>
      </template>
    </UModal>

    <UModal
      :open="!!deleting"
      title="Delete this tierlist?"
      :description="deleting ? `“${deleting.title}” will be deleted from this browser. This cannot be undone.` : undefined"
      @update:open="value => !value && (deleting = null)"
    >
      <template #footer>
        <div class="flex w-full justify-end gap-2">
          <UButton label="Cancel" color="neutral" variant="ghost" @click="deleting = null" />
          <UButton id="confirm-delete" label="Delete" color="error" icon="i-lucide-trash-2" @click="confirmDelete" />
        </div>
      </template>
    </UModal>
  </div>
</template>
