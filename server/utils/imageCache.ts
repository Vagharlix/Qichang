import { CACHE_MAX_AGE_SECONDS } from './imageProxy'

/** Une image en cache : sa clé sans extension, sa taille en octets, sa date d'écriture. */
export interface CachedImageFile {
  key: string
  size: number
  mtime: number
}

const DEFAULT_IMAGE_CACHE_MAX_MB = 1024
const SWEEP_EVERY_MS = 60 * 60 * 1000

/**
 * Fonction pure. Images du cache à supprimer, les plus anciennes d'abord : celles de plus de
 * `maxAgeMs`, puis, quand le total dépasse `maxBytes`, autant qu'il faut pour redescendre sous 80 %
 * (un cache plein n'est pas nettoyé de nouveau à chaque image).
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

/** Taille maximale du cache d'images, d'après `NUXT_IMAGE_CACHE_MAX_MB` (1 Go par défaut). */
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
 * Appelée après chaque image écrite dans le cache. Le nettoyage a lieu à la première écriture après
 * le démarrage du serveur, puis une fois par heure ou dès qu'un dixième de la taille maximale a été
 * écrit.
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
