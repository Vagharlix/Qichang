import { createHash } from 'node:crypto'
import { isProxyAllowed } from '#shared/utils/images'

/** Raster formats only: an SVG served from our origin could run scripts. */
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
 * The URL `/api/img` fetches and caches for `raw`, or null when it may not fetch it. The query
 * string and fragment are dropped: the image CDNs ignore them, and each variant would otherwise be
 * one more copy of the same image on disk. The URL parser lower-cases the host.
 */
export function canonicalImageUrl(raw: string): string | null {
  if (!isProxyAllowed(raw)) return null
  const url = new URL(raw)
  return `${url.origin}${url.pathname}`
}
