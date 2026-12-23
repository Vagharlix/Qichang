import type { MediaDetails, SearchResult } from '#shared/types/search'
import type { ExternalRef } from '#shared/types/tierlist'
import { plainText, plural } from '#shared/utils/text'

export const RANOBEDB_API = 'https://ranobedb.org/api/v0'
const IMAGE_BASE = 'https://images.ranobedb.org/'

interface RdImage { filename?: string | null, nsfw?: boolean | null }

/** La partie d'une série de RanobeDB que nous lisons (la même dans la recherche et la fiche). */
export interface RdSeries {
  id: number
  title: string
  romaji?: string | null
  title_orig?: string | null
  romaji_orig?: string | null
  lang?: string | null
  olang?: string | null
  c_start_date?: number | null
  c_num_books?: number | null
  book?: { image?: RdImage | null } | null
  // Fiche seulement
  anilist_id?: number | null
  mal_id?: number | null
  publication_status?: string | null
  book_description?: { description?: string | null } | null
  books?: { image?: RdImage | null }[] | null
  titles?: { title: string, romaji?: string | null }[] | null
  tags?: { name: string, ttype?: string }[] | null
  aliases?: string | null
}

const COUNTRIES: Record<string, string> = { 'ja': 'JP', 'ko': 'KR', 'zh-Hans': 'CN', 'zh-Hant': 'TW', 'zh': 'CN' }

/** Les dates de RanobeDB sont des nombres AAAAMMJJ, 99999999 quand elles sont inconnues. */
function yearOf(date: number | null | undefined): number | undefined {
  if (!date || date >= 99999999) return undefined
  const year = Math.floor(date / 10000)
  return year > 1800 && year < 3000 ? year : undefined
}

function imageUrl(image: RdImage | null | undefined): string {
  return image?.filename ? `${IMAGE_BASE}${encodeURIComponent(image.filename)}` : ''
}

function crossRefs(series: RdSeries): ExternalRef[] {
  const refs: ExternalRef[] = []
  if (series.anilist_id) refs.push({ provider: 'anilist', id: String(series.anilist_id) })
  if (series.mal_id) refs.push({ provider: 'mal', id: String(series.mal_id) })
  return refs
}

export function rdToResult(series: RdSeries): SearchResult {
  // `title` et `romaji` sont dans la langue d'affichage de la série (souvent l'anglais), `*_orig`
  // dans la langue d'origine.
  const english = series.lang === 'en' ? series.title : undefined
  const romaji = series.romaji_orig ?? series.romaji ?? undefined
  const native = series.title_orig ?? undefined
  const image = series.book?.image ?? series.books?.[0]?.image
  const altTitles = [
    series.title, series.romaji, series.title_orig, series.romaji_orig,
    ...(series.titles ?? []).flatMap(entry => [entry.title, entry.romaji]),
    ...(series.aliases ?? '').split('\n'),
  ].filter((value): value is string => !!value?.trim()).map(value => value.trim())
  return {
    ref: { provider: 'ranobedb', id: String(series.id) },
    crossRefs: crossRefs(series),
    category: 'novel',
    title: { english, romaji, native, fallback: series.title },
    coverUrl: imageUrl(image),
    format: 'Light novel',
    countryOfOrigin: series.olang ? COUNTRIES[series.olang] : undefined,
    year: yearOf(series.c_start_date),
    isAdult: !!image?.nsfw,
    altTitles: [...new Set(altTitles)],
  }
}

export function rdToDetails(series: RdSeries): MediaDetails {
  const facts: string[] = []
  const books = series.c_num_books ?? series.books?.length
  if (books) facts.push(plural(books, 'volume'))
  if (series.publication_status && series.publication_status !== 'unknown') {
    facts.push(series.publication_status[0]!.toUpperCase() + series.publication_status.slice(1))
  }
  return {
    // Retire la mention finale « [From [Publisher](url)] » une fois les liens aplatis.
    description: plainText(series.book_description?.description).replace(/\[From [^\]\n]*\]$/, '').trim() || undefined,
    genres: (series.tags ?? []).filter(tag => tag.ttype === 'genre').map(tag => tag.name[0]!.toUpperCase() + tag.name.slice(1)),
    crossRefs: crossRefs(series),
    facts,
  }
}
