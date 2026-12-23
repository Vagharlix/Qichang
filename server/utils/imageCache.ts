import { CACHE_MAX_AGE_SECONDS } from './imageProxy'

/** One cached image: its storage key without extension, its size in bytes, when it was written. */
export interface CachedImageFile {
  key: string
  size: number
  mtime: number
}

const DEFAULT_IMAGE_CACHE_MAX_MB = 1024
const SWEEP_EVERY_MS = 60 * 60 * 1000

/**
 * PURE. Cached images to delete, oldest first: those older than `maxAgeMs`, then, when the total
 * goes over `maxBytes`, as many as needed to bring it back under 80 % of it (so a full cache is not
 * swept again after every new image).
 */
export function imagesToEvict(files: readonly CachedImageFile[], options: { maxBytes: number, maxAgeMs: number, now: number }): string[] {
  const oldestFirst = [...files].sort((a, b) => a.mtime - b.mtime)
  let total = oldestFirst.reduce((sum, file) => sum + file.size, 0)
  const overCap = total > options.maxBytes
  const target = options.maxBytes * 0.8
  const evicted: string[] = []
  for (const file of oldestFirst) {
    const expired = options.now - file.mtime > options.maxAgeMs
    if (!expired && !(overCap && total > target)) break
    evicted.push(file.key)
    total -= file.size
  }
  return evicted
}

/** Size cap of the image cache, from `NUXT_IMAGE_CACHE_MAX_MB` (1 GB by default). */
function maxCacheBytes(): number {
  const mb = Number(useRuntimeConfig().imageCacheMaxMb)
  return (Number.isFinite(mb) && mb >= 16 ? mb : DEFAULT_IMAGE_CACHE_MAX_MB) * 1024 * 1024
}

let sweeping: Promise<void> | null = null
let lastSweep = 0
let writtenSinceSweep = 0

async function sweepImageCache(maxBytes: number): Promise<void> {
  lastSweep = Date.now()
  writtenSinceSweep = 0
  const storage = useStorage('img-cache')
  const keys = new Set(await storage.getKeys())
  const files: CachedImageFile[] = []
  for (const key of keys) {
    if (key.endsWith('.json') && !keys.has(`${key.slice(0, -5)}.bin`)) {
      await storage.removeItem(key)
      continue
    }
    if (!key.endsWith('.bin')) continue
    const meta = await storage.getMeta(key, { nativeOnly: true })
    files.push({
      key: key.slice(0, -4),
      size: Number(meta.size ?? 0),
      mtime: meta.mtime ? new Date(meta.mtime).getTime() : 0,
    })
  }
  for (const key of imagesToEvict(files, { maxBytes, maxAgeMs: CACHE_MAX_AGE_SECONDS * 1000, now: Date.now() })) {
    await storage.removeItem(`${key}.json`)
    await storage.removeItem(`${key}.bin`)
  }
}

/**
 * Called after each image written to the cache. The cache is swept at the first write after the
 * server starts, then once an hour or after a tenth of its cap was written, whichever comes first.
 */
export function noteImageCached(bytes: number): void {
  writtenSinceSweep += bytes
  if (sweeping) return
  const maxBytes = maxCacheBytes()
  if (lastSweep && writtenSinceSweep < maxBytes / 10 && Date.now() - lastSweep < SWEEP_EVERY_MS) return
  sweeping = sweepImageCache(maxBytes)
    .catch(error => console.error('[img-cache] sweep failed', error))
    .finally(() => {
      sweeping = null
    })
}
