<script setup lang="ts">
defineProps<{ wide?: boolean }>()
</script>

<template>
  <header class="border-b border-default">
    <div class="mx-auto flex h-14 items-center gap-3 px-4" :class="wide ? 'max-w-screen-2xl' : 'max-w-5xl'">
      <NuxtLink to="/" class="flex items-center gap-2 font-bold">
        <AppLogo class="size-6" />
        Qichang
      </NuxtLink>
      <nav class="flex items-center gap-1 text-sm" aria-label="Main">
        <UButton to="/lists" label="My tierlists" color="neutral" variant="ghost" size="sm" active-variant="soft" />
        <UButton to="/about" label="About" color="neutral" variant="ghost" size="sm" active-variant="soft" />
      </nav>
      <div class="ml-auto flex items-center gap-1">
        <slot />
        <UColorModeButton />
      </div>
    </div>
  </header>
</template>
