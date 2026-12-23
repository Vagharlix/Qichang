<script setup lang="ts">
import type { Category } from '#shared/types/tierlist'
import { CATEGORY_LABELS } from '~/utils/tierPresets'

const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ create: [category: Category, title: string] }>()

const CATEGORY_HINTS: Record<Category, string> = {
  anime: 'TV series, films, OVAs and ONAs, including Chinese donghua',
  manga: 'Japanese comics',
  manhwa: 'Korean manhwa, Chinese manhua and webtoons',
  novel: 'Japanese light novels and Chinese / Korean web novels',
}

const category = ref<Category>('anime')
const title = ref('')
const items = (Object.keys(CATEGORY_LABELS) as Category[]).map(value => ({
  value,
  label: CATEGORY_LABELS[value],
  description: CATEGORY_HINTS[value],
}))

watch(open, (isOpen) => {
  if (isOpen) title.value = ''
})

function submit() {
  emit('create', category.value, title.value)
}
</script>

<template>
  <UModal v-model:open="open" title="New tierlist" description="A tierlist ranks works of a single category.">
    <template #body>
      <form id="new-list-form" class="space-y-4" @submit.prevent="submit">
        <URadioGroup v-model="category" :items="items" variant="card" legend="Category" class="w-full" :ui="{ fieldset: 'grid gap-2 sm:grid-cols-2' }" />
        <UFormField label="Title" hint="Optional">
          <UInput id="new-list-title" v-model="title" :maxlength="200" placeholder="My tierlist" class="w-full" />
        </UFormField>
      </form>
    </template>
    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton label="Cancel" color="neutral" variant="ghost" @click="open = false" />
        <UButton type="submit" form="new-list-form" label="Create" icon="i-lucide-plus" />
      </div>
    </template>
  </UModal>
</template>
