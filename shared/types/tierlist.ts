/** Une tierlist couvre une seule catégorie (décision 0001). */
export type Category = 'anime' | 'manga' | 'manhwa' | 'novel'

/** Chaque valeur a son entrée dans `shared/utils/sources.ts`. Une liste partagée la contient : ne pas en retirer. */
export type ProviderId = 'anilist' | 'mal' | 'mangaupdates' | 'ranobedb' | 'kitsu' | 'custom'

export interface ExternalRef {
  provider: ProviderId
  /** Identifiant tel que donné par la source, toujours gardé en texte. */
  id: string
}

/** Description légère d'une œuvre, telle qu'une recherche la renvoie. */
export interface MediaSummary {
  ref: ExternalRef
  /** La même œuvre chez d'autres sources, par exemple l'identifiant MAL donné par AniList (`idMal`). */
  crossRefs: ExternalRef[]
  category: Category
  title: { romaji?: string, english?: string, native?: string, fallback: string }
  /** Adresse d'origine de la couverture, sur le CDN de la source. */
  coverUrl: string
  /** Couleur dominante de la couverture, affichée pendant son chargement. */
  coverColor?: string
  format?: string
  countryOfOrigin?: string
  year?: number
  isAdult: boolean
}

export interface TierItem {
  id: string
  /** Copie prise à l'ajout, pour que la liste s'affiche sans requête. */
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
  /** De haut en bas. */
  tiers: Tier[]
  /** Œuvres pas encore classées (la « réserve »). */
  unrankedItemIds: string[]
  items: Record<string, TierItem>
  settings: TierListSettings
  /** ISO 8601 */
  createdAt: string
  updatedAt: string
}
