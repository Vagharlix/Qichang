import type { MediaDetails, SearchResult } from '#shared/types/search'
import type { Category } from '#shared/types/tierlist'
import { MARKDOWN_LINK, plainText, stripFormatSuffix } from '#shared/utils/text'

export const MU_API = 'https://api.mangaupdates.com/v1'

/**
 * Types de MangaUpdates cherchés par catégorie (« any » : tous ceux qu'une tierlist prend, pour les
 * imports).
 */
export const MU_TYPES = {
  manga: ['Manga'],
  manhwa: ['Manhwa', 'Manhua'],
  novel: ['Novel'],
  any: ['Manga', 'Manhwa', 'Manhua', 'Novel'],
} as const

export type MuSearchCategory = keyof typeof MU_TYPES

/**
 * Catégorie d'un type de MangaUpdates, ou null pour ceux qu'aucune tierlist ne prend (BD
 * occidentales, doujinshi…).
 */
export function muCategory(type: string | null | undefined): Category | null {
  switch (type) {
    case 'Manga': return 'manga'
    case 'Manhwa':
    case 'Manhua': return 'manhwa'
    case 'Novel': return 'novel'
    default: return null
  }
}

/** La partie d'une série de MangaUpdates que nous lisons (la même dans la recherche et la fiche). */
export interface MuRecord {
  series_id: number | string
  title: string
  description?: string | null
  image?: { url?: { original?: string | null, thumb?: string | null } | null } | null
  type?: string | null
  year?: string | number | null
  genres?: { genre: string }[] | null
  associated?: { title: string }[] | null
  status?: string | null
  completed?: boolean | string | null
}

export interface MuSearchResponse {
  results?: { record: MuRecord, hit_title?: string }[]
}

function parseYear(value: MuRecord['year']): number | undefined {
  const year = Number(value)
  return Number.isInteger(year) && year > 1800 && year < 3000 ? year : undefined
}

/**
 * Les descriptions de MangaUpdates finissent par des blocs de liens Markdown (« **Original Novel:**
 * [Qidian](…) », « **Official Translations:** … »). Ne garder que le résumé.
 */
export function muDescription(raw: string | null | undefined): string | undefined {
  if (!raw) return undefined
  const cut = raw.search(/\n[ \t]*\*\*(?:Original|Official|Raw|Links?|Note|Source|Translations?)\b[^*]*\*\*/i)
  const synopsis = (cut > 0 ? raw.slice(0, cut) : raw)
    .split(/\n\s*\n/)
    // Retire les blocs faits seulement de liens (« [Original Web Novel](…) ») et les notes entre
    // crochets.
    .filter(block => block.replace(MARKDOWN_LINK, '').replace(/[\s,:;|/-]/g, '') !== '')
    .filter(block => !/^\s*\[[^\]]*\]\s*$/.test(block))
    .join('\n\n')
  return plainText(synopsis) || undefined
}

/** Une série de MangaUpdates en résultat de recherche (l'appelant garde les types qu'une tierlist prend). */
export function muToResult(record: MuRecord, hitTitle?: string): SearchResult {
  const details = muToDetails(record)
  const title = stripFormatSuffix(record.title)
  const altTitles = [hitTitle, ...(record.associated ?? []).map(entry => entry.title)]
    .filter((value): value is string => !!value)
    .map(value => stripFormatSuffix(value))
    .filter(value => value !== title)
  return {
    ref: { provider: 'mangaupdates', id: String(record.series_id) },
    crossRefs: [],
    category: muCategory(record.type) ?? 'novel',
    title: { fallback: title, romaji: title },
    coverUrl: record.image?.url?.original ?? '',
    format: record.type ?? 'Novel',
    year: parseYear(record.year),
    isAdult: (record.genres ?? []).some(entry => entry.genre === 'Hentai' || entry.genre === 'Adult'),
    altTitles: [...new Set(altTitles)],
    details,
  }
}

export function muToDetails(record: MuRecord): MediaDetails {
  const facts: string[] = []
  const status = record.status?.split('\n')[0]?.trim()
  if (status) facts.push(plainText(status, 120))
  return {
    description: muDescription(record.description),
    genres: (record.genres ?? []).map(entry => entry.genre),
    crossRefs: [],
    facts,
  }
}
