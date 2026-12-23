import type { ExternalRef, MediaSummary } from './tierlist'

/** A search hit: a work as described by one source (possibly merged with others). */
export interface SearchResult extends MediaSummary {
  /** Other titles (synonyms, translations), only used to recognise the same work across sources. */
  altTitles: string[]
  /** Present when the source sends them with the hit (AniList, MangaUpdates), saving a request. */
  details?: MediaDetails
}

/** Pourquoi aucune tierlist ne prend une œuvre : clip musical, BD hors d'Asie de l'Est, doujinshi. */
export type UncoveredReason = 'music' | 'region' | 'doujinshi'

/** What the preview panel shows beyond the summary. */
export interface MediaDetails {
  /** Plain text, paragraphs separated by blank lines. */
  description?: string
  genres: string[]
  /** Ids of the same work on other sources (RanobeDB knows AniList and MAL ids, AniList knows MAL ids). */
  crossRefs: ExternalRef[]
  /** Short facts such as "16 volumes" or "Ongoing". */
  facts: string[]
}
