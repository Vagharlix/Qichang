<script setup lang="ts">
/**
 * Titres d'œuvres, avec un lien vers leur page quand elles en ont une : « A, B and C », « A, B, C
 * and 4 more ».
 */
const props = withDefaults(defineProps<{
  works: { title: string, url: string | null }[]
  max?: number
}>(), { max: 5 })

const shown = computed(() => props.works.slice(0, props.max))
const rest = computed(() => props.works.length - shown.value.length)

function separator(index: number): string {
  if (index === 0) return ''
  return index === shown.value.length - 1 && !rest.value ? ' and ' : ', '
}
</script>

<template>
  <span>
    <template v-for="(work, index) in shown" :key="index">
      {{ separator(index) }}<ULink v-if="work.url" :to="work.url" target="_blank" class="text-primary">{{ work.title }}</ULink><template v-else>{{ work.title }}</template>
    </template>{{ rest ? ` and ${rest} more` : '' }}
  </span>
</template>
