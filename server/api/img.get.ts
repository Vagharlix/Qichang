import { z } from 'zod'
import { noteImageCached } from '../utils/imageCache'
import type { CachedImageMeta } from '../utils/imageProxy'
import {
  CACHE_MAX_AGE_SECONDS,
  MAX_IMAGE_BYTES,
  UPSTREAM_TIMEOUT_MS,
  cacheKey,
  canonicalImageUrl,
  normaliseContentType,
} from '../utils/imageProxy'

const querySchema = z.object({ url: z.string().min(1).max(2048) })

interface FetchedImage {
  body: Buffer
  contentType: string
}

/** Les requêtes simultanées pour la même image partagent un seul téléchargement. */
const inFlight = new Map<string, Promise<FetchedImage>>()

async function fetchUpstream(url: string): Promise<FetchedImage> {
  let response: Response
  try {
    response = await fetch(url, {
      headers: { 'User-Agent': 'TierMaker/0.1 (image proxy)' },
      // Une redirection pourrait mener hors des hôtes acceptés.
      redirect: 'error',
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    })
  }
  catch {
    throw createError({ statusCode: 502, statusMessage: 'Upstream image unreachable' })
  }

  if (!response.ok) {
    throw createError({ statusCode: 502, statusMessage: `Upstream answered ${response.status}` })
  }
  const contentType = normaliseContentType(response.headers.get('content-type'))
  if (!contentType) {
    throw createError({ statusCode: 502, statusMessage: 'Upstream did not return a supported image' })
  }
  const declaredLength = Number(response.headers.get('content-length') ?? 0)
  if (declaredLength > MAX_IMAGE_BYTES) {
    throw createError({ statusCode: 413, statusMessage: 'Image too large' })
  }
  const body = Buffer.from(await response.arrayBuffer())
  if (body.byteLength > MAX_IMAGE_BYTES) {
    throw createError({ statusCode: 413, statusMessage: 'Image too large' })
  }
  return { body, contentType }
}

/**
 * Télécharge une image et la garde sur le disque. Une écriture ratée (disque plein…) ne fait pas
 * échouer la requête.
 */
async function fetchAndStore(url: string, key: string): Promise<FetchedImage> {
  const image = await fetchUpstream(url)
  try {
    const storage = useStorage('img-cache')
    await storage.setItemRaw(`${key}.bin`, image.body)
    await storage.setItem(`${key}.json`, {
      contentType: image.contentType,
      fetchedAt: new Date().toISOString(),
    } satisfies CachedImageMeta)
    noteImageCached(image.body.byteLength)
  }
  catch (error) {
    console.error('[img-cache] write failed', error)
  }
  return image
}

export default defineEventHandler(async (event) => {
  const parsed = querySchema.safeParse(getQuery(event))
  if (!parsed.success) {
    throw createError({ statusCode: 400, statusMessage: 'Missing or invalid "url" parameter' })
  }
  const url = canonicalImageUrl(parsed.data.url)
  if (!url) {
    throw createError({ statusCode: 403, statusMessage: 'Image host not allowed' })
  }

  const storage = useStorage('img-cache')
  const key = cacheKey(url)

  let image: FetchedImage | null = null
  const meta = await storage.getItem<CachedImageMeta>(`${key}.json`)
  if (meta) {
    const raw = await storage.getItemRaw<Buffer>(`${key}.bin`)
    if (raw) image = { body: Buffer.from(raw), contentType: meta.contentType }
  }

  if (!image) {
    let pending = inFlight.get(key)
    if (!pending) {
      // Seules comptent les requêtes qui nous font appeler un CDN : une couverture en cache coûte
      // peu.
      limitRate(event, 'imageFetch')
      pending = fetchAndStore(url, key).finally(() => inFlight.delete(key))
      inFlight.set(key, pending)
    }
    image = await pending
  }

  setResponseHeaders(event, {
    'Content-Type': image.contentType,
    'Cache-Control': `public, max-age=${CACHE_MAX_AGE_SECONDS}, immutable`,
    'Access-Control-Allow-Origin': '*',
    'Cross-Origin-Resource-Policy': 'cross-origin',
    'X-Content-Type-Options': 'nosniff',
  })
  return image.body
})
