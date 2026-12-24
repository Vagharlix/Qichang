<script setup lang="ts">
import { CATEGORY_LABELS } from '~/utils/tierPresets'

useHead({ title: 'Qichang' })
</script>

<template>
  <main class="mx-auto flex min-h-dvh max-w-3xl flex-col justify-center gap-6 px-4 py-12">
    <div class="space-y-3">
      <h1 class="text-4xl font-bold tracking-tight">
        Qichang
      </h1>
      <p class="text-lg text-muted">
        Rank the anime, manga, manhwa and novels you have read or watched. No account needed:
        your lists stay in your browser, and you can export them as an image or a file.
      </p>
    </div>
    <ul class="flex flex-wrap gap-2">
      <li v-for="label in CATEGORY_LABELS" :key="label">
        <UBadge :label="label" color="neutral" variant="subtle" size="lg" />
      </li>
    </ul>
    <div>
      <UButton to="/lists" size="xl" trailing-icon="i-lucide-arrow-right" label="Open my tierlists" />
    </div>
  </main>
</template>
