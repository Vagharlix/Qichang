import type { MediaDetails, SearchResult } from '#shared/types/search'
import type { Category, ExternalRef } from '#shared/types/tierlist'
import { plainText } from '#shared/utils/text'

export const ANILIST_ENDPOINT = 'https://graphql.anilist.co'
const PER_PAGE = 10

/** Error thrown when a source refuses or fails a request; `retryAfter` in seconds when it said so. */
export class SourceError extends Error {
  constructor(message: string, readonly status: number, readonly retryAfter?: number) {
    super(message)
    this.name = 'SourceError'
  }
}

export interface AniListMedia {
  id: number
  idMal?: number | null
  type?: 'ANIME' | 'MANGA' | null
  format?: string | null
  status?: string | null
  countryOfOrigin?: string | null
  isAdult?: boolean | null
  startDate?: { year?: number | null } | null
  title?: { romaji?: string | null, english?: string | null, native?: string | null } | null
  synonyms?: (string | null)[] | null
  coverImage?: { large?: string | null, color?: string | null } | null
  description?: string | null
  genres?: (string | null)[] | null
  episodes?: number | null
  chapters?: number | null
  volumes?: number | null
}

/** What a list item needs (imports fetch hundreds of works: no summaries). */
export const MEDIA_SUMMARY_FIELDS = `
  id idMal type format status countryOfOrigin isAdult
  startDate { year }
  title { romaji english native }
  synonyms
  coverImage { large color }
`
const MEDIA_FIELDS = `${MEDIA_SUMMARY_FIELDS}
  description(asHtml: false)
  genres episodes chapters volumes
`

/**
 * One request per search. Manhwa / manhua / webtoon are three AniList countries, fetched with
 * aliases in the same request (decision Q1: manhua goes with manhwa, donghua stay in anime).
 */
export function buildSearchQuery(category: Category): { query: string, aliases: string[] } {
  const page = (alias: string, filter: string) =>
    `${alias}: Page(perPage: ${PER_PAGE}) { media(search: $search, sort: SEARCH_MATCH, ${filter}) { ${MEDIA_FIELDS} } }`
  const comic = 'type: MANGA, format_in: [MANGA, ONE_SHOT]'
  const pages: Record<string, string> = category === 'anime'
    ? { anime: 'type: ANIME, format_not_in: [MUSIC]' }
    : category === 'manga'
      ? { manga: `${comic}, countryOfOrigin: JP` }
      : category === 'manhwa'
        ? { kr: `${comic}, countryOfOrigin: KR`, cn: `${comic}, countryOfOrigin: CN`, tw: `${comic}, countryOfOrigin: TW` }
        : { novel: 'type: MANGA, format_in: [NOVEL]' }
  const aliases = Object.keys(pages)
  const body = aliases.map(alias => page(alias, pages[alias]!)).join('\n')
  return { query: `query ($search: String) {\n${body}\n}`, aliases }
}

const FORMATS: Record<string, string> = {
  TV: 'TV', TV_SHORT: 'TV short', MOVIE: 'Movie', SPECIAL: 'Special', OVA: 'OVA', ONA: 'ONA',
  MUSIC: 'Music', MANGA: 'Manga', NOVEL: 'Novel', ONE_SHOT: 'One shot',
}
const STATUSES: Record<string, string> = {
  FINISHED: 'Finished', RELEASING: 'Releasing', NOT_YET_RELEASED: 'Not yet released', CANCELLED: 'Cancelled', HIATUS: 'On hiatus',
}

function formatLabel(media: AniListMedia): string | undefined {
  if (!media.format) return undefined
  if (media.format === 'MANGA' && media.countryOfOrigin === 'KR') return 'Manhwa'
  if (media.format === 'MANGA' && (media.countryOfOrigin === 'CN' || media.countryOfOrigin === 'TW')) return 'Manhua'
  return FORMATS[media.format] ?? media.format
}

/** Category of an AniList entry, or null when it fits none of ours (music videos, OEL comics…). */
export function categoryOf(media: AniListMedia): Category | null {
  if (media.type === 'ANIME') return media.format === 'MUSIC' ? null : 'anime'
  if (media.format === 'NOVEL') return 'novel'
  if (media.format !== 'MANGA' && media.format !== 'ONE_SHOT') return null
  if (media.countryOfOrigin === 'JP') return 'manga'
  if (media.countryOfOrigin === 'KR' || media.countryOfOrigin === 'CN' || media.countryOfOrigin === 'TW') return 'manhwa'
  return null
}

/** Why no tierlist can hold a work: a music video, a comic from outside East Asia, a doujinshi. */
export type UncoveredReason = 'music' | 'region' | 'doujinshi'

export function uncoveredReason(media: AniListMedia): UncoveredReason | null {
  if (categoryOf(media)) return null
  return media.type === 'ANIME' ? 'music' : 'region'
}

function aniListDetails(media: AniListMedia): MediaDetails {
  const facts: string[] = []
  if (media.status && STATUSES[media.status]) facts.push(STATUSES[media.status]!)
  const count = (value: number | null | undefined, unit: string) => {
    if (value) facts.push(`${value} ${unit}${value === 1 ? '' : 's'}`)
  }
  count(media.episodes, 'episode')
  count(media.volumes, 'volume')
  count(media.chapters, 'chapter')
  return {
    description: plainText(media.description) || undefined,
    genres: (media.genres ?? []).filter((genre): genre is string => !!genre),
    crossRefs: media.idMal ? [{ provider: 'mal', id: String(media.idMal) }] : [],
    facts,
  }
}

export function aniListToResult(media: AniListMedia, category: Category): SearchResult {
  const title = media.title ?? {}
  const crossRefs: ExternalRef[] = media.idMal ? [{ provider: 'mal', id: String(media.idMal) }] : []
  return {
    ref: { provider: 'anilist', id: String(media.id) },
    crossRefs,
    category,
    title: {
      romaji: title.romaji ?? undefined,
      english: title.english ?? undefined,
      native: title.native ?? undefined,
      fallback: title.english ?? title.romaji ?? title.native ?? `AniList #${media.id}`,
    },
    coverUrl: media.coverImage?.large ?? '',
    coverColor: media.coverImage?.color ?? undefined,
    format: formatLabel(media),
    countryOfOrigin: media.countryOfOrigin ?? undefined,
    year: media.startDate?.year ?? undefined,
    isAdult: !!media.isAdult,
    altTitles: (media.synonyms ?? []).filter((synonym): synonym is string => !!synonym),
    details: aniListDetails(media),
  }
}

/** Interleave the pages of a multi-country search so every country shows near the top. */
export function interleave<T>(lists: T[][]): T[] {
  const out: T[] = []
  const longest = Math.max(0, ...lists.map(list => list.length))
  for (let index = 0; index < longest; index++) {
    for (const list of lists) {
      if (index < list.length) out.push(list[index]!)
    }
  }
  return out
}

/** After a 429, AniList is left alone until its limit resets (epoch ms). */
let blockedUntil = 0

/**
 * Seconds to wait after a 429. The browser cannot read `Retry-After` (AniList does not expose
 * it to scripts) but can read `X-RateLimit-Reset`, an epoch time in seconds.
 */
export function retryDelay(headers: Headers, now = Date.now()): number {
  const retryAfter = Number(headers.get('retry-after'))
  if (retryAfter > 0) return Math.ceil(retryAfter)
  const reset = Number(headers.get('x-ratelimit-reset'))
  if (reset > 0) return Math.min(120, Math.max(1, Math.ceil(reset - now / 1000)))
  return 60
}

export async function aniListRequest<T>(query: string, variables: Record<string, unknown>, signal?: AbortSignal): Promise<T> {
  const wait = Math.ceil((blockedUntil - Date.now()) / 1000)
  if (wait > 0) throw new SourceError('AniList is busy', 429, wait)
  let response: Response
  try {
    response = await fetch(ANILIST_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify({ query, variables }),
      signal,
    })
  }
  catch (error) {
    if (signal?.aborted) throw error
    throw new SourceError('AniList is unreachable', 0)
  }
  if (response.status === 429) {
    const delay = retryDelay(response.headers)
    blockedUntil = Date.now() + delay * 1000
    throw new SourceError('AniList is busy', 429, delay)
  }
  const payload = await response.json().catch(() => null) as { data?: T, errors?: { message: string, status?: number }[] } | null
  const firstError = payload?.errors?.[0]
  if (!response.ok || !payload?.data || firstError) {
    const status = firstError?.status ?? response.status
    throw new SourceError(firstError?.message ?? `AniList answered ${response.status}`, status === 200 ? 500 : status)
  }
  return payload.data
}

export async function searchAniList(category: Category, search: string, signal?: AbortSignal): Promise<SearchResult[]> {
  const { query, aliases } = buildSearchQuery(category)
  const data = await aniListRequest<Record<string, { media: AniListMedia[] }>>(query, { search }, signal)
  return interleave(aliases.map(alias => data[alias]?.media ?? []))
    .filter(media => categoryOf(media) === category)
    .map(media => aniListToResult(media, category))
}

export async function aniListMediaDetails(id: string, signal?: AbortSignal): Promise<MediaDetails> {
  const data = await aniListRequest<{ Media: AniListMedia }>(
    `query ($id: Int) { Media(id: $id) { ${MEDIA_FIELDS} } }`,
    { id: Number(id) },
    signal,
  )
  return aniListDetails(data.Media)
}
