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
 * Covers of works added by hand: a small image chosen by the user, kept in the list itself as a
 * data URL. Drawn on a canvas without tainting it, and never sent anywhere.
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

/** True when `/api/img` may fetch this URL: HTTPS, default port, no credentials, allowed host. */
export function isProxyAllowed(raw: string): boolean {
  const url = parseHttpsUrl(raw)
  if (!url || url.username || url.password || url.port) return false
  return PROXY_ALLOWED_HOSTS.includes(url.hostname)
}

/** URL to put in <img src> / load into a canvas for a given cover. */
export function coverSrc(raw: string): string {
  if (isDataCover(raw)) return raw
  const url = parseHttpsUrl(raw)
  if (url && DIRECT_CORS_HOSTS.includes(url.hostname)) return url.href
  if (isProxyAllowed(raw)) return `${IMAGE_PROXY_PATH}?url=${encodeURIComponent(raw)}`
  // Unknown host: returned as is. It displays, but taints a canvas (export falls back to a placeholder).
  return raw
}

/**
 * True when the image at `coverSrc(raw)` is served with CORS headers, so it can be loaded with
 * `crossorigin="anonymous"` and drawn on a canvas without tainting it.
 */
export function isCanvasSafe(raw: string): boolean {
  return isDataCover(raw) || isProxyAllowed(raw)
}
