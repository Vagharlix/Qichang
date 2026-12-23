<script setup lang="ts">
import { manualWork, readCoverFile } from '~/utils/manualWork'
import { CATEGORY_LABELS } from '~/utils/tierPresets'

const open = defineModel<boolean>('open', { default: false })
const props = defineProps<{ initialTitle?: string }>()
const store = useTierlistStore()

const title = ref('')
const year = ref<number | null>(null)
const coverUrl = ref('')
const coverError = ref('')
const error = ref('')
const reading = ref(false)
const fileInput = useTemplateRef<HTMLInputElement>('file')

watch(open, (value) => {
  if (!value) return
  title.value = props.initialTitle?.trim() ?? ''
  year.value = null
  coverUrl.value = ''
  coverError.value = ''
  error.value = ''
})

async function onFile(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0]
  coverError.value = ''
  if (!file) return
  reading.value = true
  try {
    coverUrl.value = await readCoverFile(file)
  }
  catch (cause) {
    coverUrl.value = ''
    coverError.value = cause instanceof Error ? cause.message : 'This image cannot be read.'
  }
  finally {
    reading.value = false
  }
}

function removeCover() {
  coverUrl.value = ''
  if (fileInput.value) fileInput.value.value = ''
}

function add() {
  const media = manualWork({ title: title.value, year: year.value, coverUrl: coverUrl.value }, store.list.category)
  if (!media) {
    error.value = 'Give the work a title.'
    return
  }
  const result = store.addMedia(media)
  if (result.status === 'duplicate') {
    error.value = `“${store.itemTitle(result.item.id)}” is already in ${store.itemPlace(result.item.id)}.`
    return
  }
  if (result.status !== 'added') {
    error.value = 'This tierlist is full.'
    return
  }
  store.select(result.item.id)
  open.value = false
}
</script>

<template>
  <UModal
    v-model:open="open"
    title="Add a work by hand"
    :description="`For a ${CATEGORY_LABELS[store.list.category].toLowerCase()} that no source knows. It goes to Unranked.`"
  >
    <template #body>
      <form id="manual-add-form" class="space-y-4" @submit.prevent="add">
        <UFormField label="Title" required>
          <UInput id="manual-title" v-model="title" :maxlength="500" class="w-full" autofocus />
        </UFormField>
        <UFormField label="Year" help="Optional.">
          <UInputNumber id="manual-year" v-model="year" :min="1800" :max="2200" :format-options="{ useGrouping: false }" placeholder="e.g. 2019" class="w-44" />
        </UFormField>
        <UFormField label="Cover" help="Optional: an image from your computer. It stays in this tierlist and is never uploaded." :error="coverError || undefined">
          <div class="flex items-end gap-3">
            <img v-if="coverUrl" id="manual-cover" :src="coverUrl" alt="Chosen cover" class="h-28 w-20 rounded-sm object-cover">
            <div class="flex flex-col gap-1.5">
              <input
                id="manual-cover-file"
                ref="file"
                type="file"
                accept="image/*"
                aria-label="Cover image"
                class="text-sm file:mr-2 file:cursor-pointer file:rounded-md file:border file:border-default file:bg-elevated file:px-2.5 file:py-1.5 file:text-sm"
                @change="onFile"
              >
              <UButton v-if="coverUrl" label="Remove the cover" color="neutral" variant="link" size="xs" class="self-start px-0" @click="removeCover" />
            </div>
          </div>
        </UFormField>
        <UAlert v-if="error" id="manual-error" color="error" variant="subtle" icon="i-lucide-circle-alert" :description="error" />
      </form>
    </template>
    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton label="Cancel" color="neutral" variant="ghost" @click="open = false" />
        <UButton type="submit" form="manual-add-form" label="Add to Unranked" icon="i-lucide-plus" :loading="reading" :disabled="reading" />
      </div>
    </template>
  </UModal>
</template>
