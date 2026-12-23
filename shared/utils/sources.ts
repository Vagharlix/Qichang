/**
 * Registre des sources : ce que le site sait de chacune, à un seul endroit. Les hôtes des images,
 * la Content-Security-Policy, le schéma d'une liste, les liens et la page About en découlent.
 * Interroger une source (recherche, fiche) est l'affaire de `app/utils/search/sources.ts`.
 */
import type { Category, ExternalRef, ProviderId } from '../types/tierlist'

type WorkKind = 'anime' | 'manga'

interface SourceInfo {
  name: string
  /** Catégories où la recherche l'interroge ; aucune pour ce qui n'est pas une source de recherche. */
  categories: readonly Category[]
  /** Page d'une œuvre sur le site de la source, null quand il n'y en a pas. */
  page: (id: string, kind: WorkKind) => string | null
  /**
   * Hôte des couvertures. `cors` : il envoie les en-têtes CORS, donc le navigateur charge ses
   * images directement et peut les dessiner dans l'image exportée. Les autres passent par `/api/img`.
   */
  covers: { host: string, cors: boolean } | null
  /** Origine que le navigateur appelle lui-même ; null quand notre serveur fait le relais. */
  browserApi: string | null
  /** Crédit de la page About. */
  credit: { site: string, use: string, terms: string, termsLabel?: string } | null
}

/** Les sources que la recherche interroge : chacune a son client dans `app/utils/search/sources.ts`. */
export type SearchSource = Exclude<ProviderId, 'mal' | 'custom'>

/**
 * Par priorité : la première source qui connaît une œuvre la décrit (décision 0004). Mesuré sur
 * des cas difficiles (décembre 2026) : AniList ne liste aucun web novel coréen ou chinois,
 * MangaUpdates les trouve, ainsi que les manhwa et manhua absents d'AniList ; Kitsu trouve les
 * anime que seul MyAnimeList liste (saisons coupées en deux…).
 */
export const SOURCES: Readonly<Record<ProviderId, SourceInfo>> = {
  anilist: {
    name: 'AniList',
    categories: ['anime', 'manga', 'manhwa', 'novel'],
    page: (id, kind) => `https://anilist.co/${kind}/${id}`,
    covers: { host: 's4.anilist.co', cors: true },
    browserApi: 'https://graphql.anilist.co',
    credit: {
      site: 'https://anilist.co',
      use: 'Anime, manga, manhwa, manhua and light novel search, details and covers; import of public AniList lists.',
      terms: 'https://docs.anilist.co/guide/terms-of-use',
    },
  },
  kitsu: {
    name: 'Kitsu',
    categories: ['anime'],
    page: (id, kind) => `https://kitsu.app/${kind}/${id}`,
    covers: { host: 'media.kitsu.app', cors: false },
    browserApi: 'https://kitsu.app',
    credit: {
      site: 'https://kitsu.app',
      use: 'Anime search, details and covers, for the works AniList does not list separately (prologues, split seasons…); works of MyAnimeList exports that AniList lacks.',
      terms: 'https://hummingbird-me.github.io/api-docs/',
      termsLabel: 'API',
    },
  },
  ranobedb: {
    name: 'RanobeDB',
    categories: ['novel'],
    page: id => `https://ranobedb.org/series/${id}`,
    covers: { host: 'images.ranobedb.org', cors: false },
    browserApi: null,
    credit: {
      site: 'https://ranobedb.org',
      use: 'Light novel search, details and covers. Data under the Open Database License (ODbL), used for non-commercial purposes.',
      terms: 'https://ranobedb.org/about',
    },
  },
  mangaupdates: {
    name: 'MangaUpdates',
    categories: ['manga', 'manhwa', 'novel'],
    // Le site utilise l'identifiant numérique de l'API écrit en base 36 (vérifié avec son champ `url`).
    page: id => /^\d+$/.test(id) ? `https://www.mangaupdates.com/series/${BigInt(id).toString(36)}` : null,
    covers: { host: 'cdn.mangaupdates.com', cors: false },
    browserApi: null,
    credit: {
      site: 'https://www.mangaupdates.com',
      use: 'Manga, manhwa, manhua and web novel search, details and covers; works of MyAnimeList exports that AniList and Kitsu lack.',
      terms: 'https://api.mangaupdates.com',
    },
  },
  mal: {
    name: 'MyAnimeList',
    categories: [],
    page: (id, kind) => `https://myanimelist.net/${kind}/${id}`,
    covers: { host: 'cdn.myanimelist.net', cors: true },
    browserApi: null,
    credit: {
      site: 'https://myanimelist.net',
      use: 'Import of the list export file that you download from MyAnimeList; covers of imported works.',
      terms: 'https://myanimelist.net/about/terms_of_use',
    },
  },
  // Œuvres ajoutées à la main : identifiant tiré au hasard, couverture gardée dans la liste.
  custom: { name: 'Custom', categories: [], page: () => null, covers: null, browserApi: null, credit: null },
}

export function isSearchSource(provider: ProviderId): provider is SearchSource {
  return SOURCES[provider].categories.length > 0
}

/** Sources interrogées pour une catégorie, par priorité. */
export function sourcesFor(category: Category): SearchSource[] {
  return (Object.keys(SOURCES) as ProviderId[]).filter(isSearchSource).filter(source => SOURCES[source].categories.includes(category))
}

/** Page d'une œuvre sur le site de sa source, null quand elle n'en a pas. */
export function sourceUrl(ref: ExternalRef, category: Category): string | null {
  return SOURCES[ref.provider].page(ref.id, category === 'anime' ? 'anime' : 'manga')
}

/** Clé d'une œuvre chez une source : « anilist:1 ». */
export function refKey(ref: ExternalRef): string {
  return `${ref.provider}:${ref.id}`
}

/** « AniList, Kitsu and MangaUpdates » (ou « or »). */
export function sourceNames(providers: readonly ProviderId[], word: 'and' | 'or' = 'and'): string {
  return new Intl.ListFormat('en-GB', { type: word === 'and' ? 'conjunction' : 'disjunction' })
    .format(providers.map(provider => SOURCES[provider].name))
}
