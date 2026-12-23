import { createHash } from 'node:crypto'
import { isProxyAllowed } from '#shared/utils/images'

/** Formats matriciels seulement : un SVG servi par notre site pourrait exécuter des scripts. */
const ALLOWED_IMAGE_TYPES: readonly string[] = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
]

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024
export const UPSTREAM_TIMEOUT_MS = 10_000
export const CACHE_MAX_AGE_SECONDS = 30 * 24 * 60 * 60

export function normaliseContentType(header: string | null): string | null {
  if (!header) return null
  const type = header.split(';')[0]!.trim().toLowerCase()
  return ALLOWED_IMAGE_TYPES.includes(type) ? type : null
}

export function cacheKey(url: string): string {
  return createHash('sha256').update(url).digest('hex')
}

export interface CachedImageMeta {
  contentType: string
  fetchedAt: string
}

/**
 * L'adresse que `/api/img` télécharge et garde pour `raw`, ou null quand elle n'en a pas le droit.
 * Les paramètres et le fragment sont retirés : les CDN d'images les ignorent, et chaque variante
 * serait sinon une copie de plus de la même image sur le disque. L'analyse de l'adresse met l'hôte
 * en minuscules.
 */
export function canonicalImageUrl(raw: string): string | null {
  if (!isProxyAllowed(raw)) return null
  const url = new URL(raw)
  return `${url.origin}${url.pathname}`
}
