<script setup lang="ts">
/**
 * Toutes les couvertures (<img>) passent par ce composant, pour qu'une adresse soit toujours
 * demandée dans le même mode CORS. Le CDN d'AniList n'envoie les en-têtes CORS que si la requête
 * porte un Origin : si une page charge une couverture sans `crossorigin` et une autre avec, le
 * navigateur peut resservir la première réponse (sans CORS) et bloquer la seconde, ce qui casse
 * l'export sur canvas.
 */
const props = defineProps<{ url: string }>()

const src = computed(() => coverSrc(props.url))
const crossorigin = computed(() => (isCanvasSafe(props.url) ? 'anonymous' : undefined))
</script>

<template>
  <img :src="src" :crossorigin="crossorigin" alt="" draggable="false" decoding="async">
</template>
