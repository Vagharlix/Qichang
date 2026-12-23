// https://nuxt.com/docs/api/configuration/nuxt-config
import { SECURITY_HEADERS } from './shared/utils/securityHeaders'

export default defineNuxtConfig({
  compatibilityDate: '2026-12-01',

  modules: ['@nuxt/ui', '@pinia/nuxt', '@vueuse/nuxt', '@nuxt/eslint'],

  css: ['~/assets/css/main.css'],

  devtools: { enabled: false },

  app: {
    head: {
      htmlAttrs: { lang: 'en' },
      title: 'TierMaker',
      link: [{ rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' }],
      meta: [{ name: 'description', content: 'Personal tierlists for anime, manga, manhwa and light novels. No account needed.' }],
    },
  },

  // Polices servies par le site avec @fontsource (voir main.css) : aucune requête vers un CDN de
  // polices.
  ui: { fonts: false },

  // Icônes prises dans le paquet installé @iconify-json/lucide, jamais dans l'API d'Iconify.
  icon: {
    serverBundle: { collections: ['lucide'] },
    clientBundle: { scan: true },
    fallbackToApi: false,
  },

  routeRules: {
    '/': { prerender: true },
    '/about': { prerender: true },
    // Les listes sont dans IndexedDB et dessinées sur <canvas> : rendu dans le navigateur
    // seulement.
    '/lists': { ssr: false },
    '/lists/**': { ssr: false },
    '/editor': { redirect: '/lists' },
  },

  // En-têtes de sécurité sur toutes les réponses. En production seulement : le serveur de
  // développement (Vite) charge du code d'une façon que cette politique bloquerait.
  $production: {
    routeRules: {
      '/**': { headers: { ...SECURITY_HEADERS } },
    },
  },

  runtimeConfig: {
    // NUXT_IMAGE_CACHE_MAX_MB : taille maximale du cache de couvertures sur le disque (les plus
    // anciennes partent d'abord).
    imageCacheMaxMb: 1024,
    // NUXT_TRUST_PROXY=true derrière un proxy inverse, pour que les limites voient l'adresse de
    // chaque visiteur.
    trustProxy: false,
  },

  typescript: {
    strict: true,
  },

  nitro: {
    preset: 'node-server',
    storage: {
      // Cache disque des couvertures relayées (dossier à monter comme volume Docker).
      'img-cache': { driver: 'fs', base: './.data/img-cache' },
      // Résultats de recherche gardés une heure (defineCachedFunction). Le cache en mémoire par
      // défaut n'oublie jamais une entrée ; celui-ci garde les 20 Mo les plus récents.
      'cache': { driver: 'lru-cache', max: 5000, maxSize: 20 * 1024 * 1024 },
    },
  },

  eslint: {
    config: { stylistic: false },
  },
})
