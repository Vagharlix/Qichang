/**
 * Comment interroger chaque source. AniList et Kitsu répondent au navigateur ; les autres
 * n'envoient pas d'en-têtes CORS et passent par notre serveur. Le reste (nom, catégories, liens,
 * images, crédit) est dans `shared/utils/sources.ts`.
 */
import type { MediaDetails, SearchResult } from '#shared/types/search'
import type { Category, ExternalRef } from '#shared/types/tierlist'
import { isSearchSource, type SearchSource } from '#shared/utils/sources'
import { aniListMediaDetails, searchAniList } from './anilist'
import { kitsuMediaDetails, searchKitsu } from './kitsu'
import { fetchRoute } from './request'

interface SourceClient {
  search: (category: Category, terms: string, signal?: AbortSignal) => Promise<SearchResult[]>
  /** Kitsu numérote les anime et les manga séparément, d'où la catégorie. */
  details: (id: string, category: Category, signal?: AbortSignal) => Promise<MediaDetails>
}

/** Une source relayée par notre serveur : `/api/<source>/search` et `/api/<source>/series/<id>`. */
function relayed(source: SearchSource): SourceClient {
  return {
    search: (category, terms, signal) => fetchRoute(`/api/${source}/search`, { q: terms, category }, signal),
    details: (id, _category, signal) => fetchRoute(`/api/${source}/series/${encodeURIComponent(id)}`, {}, signal),
  }
}

const CLIENTS: Record<SearchSource, SourceClient> = {
  anilist: { search: searchAniList, details: (id, _category, signal) => aniListMediaDetails(id, signal) },
  kitsu: { search: searchKitsu, details: (id, category, signal) => kitsuMediaDetails(category, id, signal) },
  ranobedb: relayed('ranobedb'),
  mangaupdates: relayed('mangaupdates'),
}

export function searchSource(source: SearchSource, category: Category, terms: string, signal?: AbortSignal): Promise<SearchResult[]> {
  return CLIENTS[source].search(category, terms, signal)
}

/** Fiche d'une œuvre chez sa source, ou null quand elle n'en donne pas (MyAnimeList, ajout à la main). */
export async function fetchDetails(ref: ExternalRef, category: Category, signal?: AbortSignal): Promise<MediaDetails | null> {
  return isSearchSource(ref.provider) ? CLIENTS[ref.provider].details(ref.id, category, signal) : null
}
