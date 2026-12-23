import type { ExternalRef, MediaSummary } from './tierlist'

/** Un résultat de recherche : une œuvre décrite par une source (parfois fusionnée avec d'autres). */
export interface SearchResult extends MediaSummary {
  /**
   * Autres titres (synonymes, traductions), qui servent seulement à reconnaître la même œuvre d'une
   * source à l'autre.
   */
  altTitles: string[]
  /** Présente quand la source l'envoie avec le résultat (AniList, MangaUpdates), ce qui évite une requête. */
  details?: MediaDetails
}

/** Pourquoi aucune tierlist ne prend une œuvre : clip musical, BD hors d'Asie de l'Est, doujinshi. */
export type UncoveredReason = 'music' | 'region' | 'doujinshi'

/** Ce que l'aperçu montre en plus de l'essentiel. */
export interface MediaDetails {
  /** Texte simple, paragraphes séparés par une ligne vide. */
  description?: string
  genres: string[]
  /**
   * Identifiants de la même œuvre chez d'autres sources (RanobeDB connaît ceux d'AniList et de MAL,
   * AniList ceux de MAL).
   */
  crossRefs: ExternalRef[]
  /** Faits courts, comme « 16 volumes » ou « Ongoing ». */
  facts: string[]
}
