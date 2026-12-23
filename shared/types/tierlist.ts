/** One tierlist covers exactly one category (decision Q2). */
export type Category = 'anime' | 'manga' | 'manhwa' | 'novel'

/** Chaque valeur a son entrée dans `shared/utils/sources.ts`. Une liste partagée la contient : ne pas en retirer. */
export type ProviderId = 'anilist' | 'mal' | 'mangaupdates' | 'ranobedb' | 'kitsu' | 'custom'

export interface ExternalRef {
  provider: ProviderId
  /** Identifier as given by the provider, always stored as a string. */
  id: string
}

/** Lightweight description of a work, as returned by a search. */
export interface MediaSummary {
  ref: ExternalRef
  /** Same work on other providers, e.g. the MAL id given by AniList (`idMal`). */
  crossRefs: ExternalRef[]
  category: Category
  title: { romaji?: string, english?: string, native?: string, fallback: string }
  /** Original cover URL on the provider's CDN. */
  coverUrl: string
  /** Dominant colour of the cover, used as a placeholder while it loads. */
  coverColor?: string
  format?: string
  countryOfOrigin?: string
  year?: number
  isAdult: boolean
}

export interface TierItem {
  id: string
  /** Snapshot taken when the item was added, so the list renders without network calls. */
  media: MediaSummary
  note?: string
}

export interface Tier {
  id: string
  label: string
  /** #RRGGBB */
  color: string
  itemIds: string[]
}

export type TitleLanguage = 'romaji' | 'english' | 'native'
export type ItemSize = 'small' | 'medium' | 'large'

export interface TierListSettings {
  titleLanguage: TitleLanguage
  showTitles: boolean
  itemSize: ItemSize
}

export interface TierList {
  schemaVersion: 1
  id: string
  title: string
  category: Category
  /** Top to bottom. */
  tiers: Tier[]
  /** Items not ranked yet ("reserve"). */
  unrankedItemIds: string[]
  items: Record<string, TierItem>
  settings: TierListSettings
  /** ISO 8601 */
  createdAt: string
  updatedAt: string
}
