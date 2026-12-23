import { SOURCES } from './sources'

/**
 * Hôtes des couvertures (registre des sources). Mesuré le 2026-12-03 : ceux d'AniList et de
 * MyAnimeList envoient les en-têtes CORS, donc leurs images se dessinent sur un <canvas> ; celles
 * des autres passent par notre route `/api/img`.
 */
const COVER_HOSTS = Object.values(SOURCES).flatMap(source => source.covers ?? [])
export const DIRECT_CORS_HOSTS: readonly string[] = COVER_HOSTS.filter(covers => covers.cors).map(covers => covers.host)
const PROXY_ALLOWED_HOSTS: readonly string[] = COVER_HOSTS.map(covers => covers.host)

const IMAGE_PROXY_PATH = '/api/img'

/**
 * Couvertures des œuvres ajoutées à la main : une petite image choisie par l'utilisateur, gardée
 * dans la liste en data URL. Elle se dessine sur un canvas sans le contaminer et n'est envoyée
 * nulle part.
 */
const DATA_COVER = /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/
export const MAX_DATA_COVER_LENGTH = 200_000

export function isDataCover(raw: string): boolean {
  return raw.length <= MAX_DATA_COVER_LENGTH && DATA_COVER.test(raw)
}

function parseHttpsUrl(raw: string): URL | null {
  try {
    const url = new URL(raw)
    return url.protocol === 'https:' ? url : null
  }
  catch {
    return null
  }
}

/**
 * Vrai quand `/api/img` a le droit de télécharger cette adresse : HTTPS, port par défaut, sans
 * identifiants, hôte accepté.
 */
export function isProxyAllowed(raw: string): boolean {
  const url = parseHttpsUrl(raw)
  if (!url || url.username || url.password || url.port) return false
  return PROXY_ALLOWED_HOSTS.includes(url.hostname)
}

/** Adresse à mettre dans <img src> ou à charger dans un canvas pour une couverture. */
export function coverSrc(raw: string): string {
  if (isDataCover(raw)) return raw
  const url = parseHttpsUrl(raw)
  if (url && DIRECT_CORS_HOSTS.includes(url.hostname)) return url.href
  if (isProxyAllowed(raw)) return `${IMAGE_PROXY_PATH}?url=${encodeURIComponent(raw)}`
  // Hôte inconnu : rendu tel quel. L'image s'affiche, mais contamine un canvas (l'export dessine
  // une case à la place).
  return raw
}

/**
 * Vrai quand l'image de `coverSrc(raw)` est servie avec les en-têtes CORS : elle peut alors être
 * chargée avec `crossorigin="anonymous"` et dessinée sur un canvas sans le contaminer.
 */
export function isCanvasSafe(raw: string): boolean {
  return isDataCover(raw) || isProxyAllowed(raw)
}
