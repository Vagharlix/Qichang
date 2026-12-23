import { describe, expect, it } from 'vitest'
import { imagesToEvict, type CachedImageFile } from '../../server/utils/imageCache'
import { canonicalImageUrl } from '../../server/utils/imageProxy'
import { RATE_RULES, takeToken } from '../../server/utils/rateLimit'
import { ANILIST_ENDPOINT } from '../../app/utils/search/anilist'
import { KITSU_API } from '../../app/utils/search/kitsu'
import { DIRECT_CORS_HOSTS } from '../../shared/utils/images'
import { CONTENT_SECURITY_POLICY, SECURITY_HEADERS } from '../../shared/utils/securityHeaders'

const MB = 1024 * 1024
const DAY = 24 * 60 * 60 * 1000

describe('canonicalImageUrl', () => {
  it('drops the query string and fragment, so variants share one cache entry', () => {
    const plain = 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx1.png'
    expect(canonicalImageUrl(plain)).toBe(plain)
    expect(canonicalImageUrl(`${plain}?a=1`)).toBe(plain)
    expect(canonicalImageUrl(`${plain}#x`)).toBe(plain)
    expect(canonicalImageUrl('https://S4.ANILIST.CO/file/anilistcdn/media/anime/cover/medium/bx1.png')).toBe(plain)
    expect(canonicalImageUrl('https://media.kitsu.app/anime/poster_images/1/small.jpg?1597604210'))
      .toBe('https://media.kitsu.app/anime/poster_images/1/small.jpg')
  })

  it('refuses what the proxy may not fetch', () => {
    for (const url of [
      'http://s4.anilist.co/a.png',
      'https://s4.anilist.co:8443/a.png',
      'https://user@s4.anilist.co/a.png',
      'https://s4.anilist.co.example.com/a.png',
      'https://127.0.0.1/a.png',
      'not a url',
    ]) expect(canonicalImageUrl(url), url).toBeNull()
  })
})

describe('imagesToEvict', () => {
  const now = 100 * DAY
  const options = { maxBytes: 10 * MB, maxAgeMs: 30 * DAY, now }
  const file = (key: string, size: number, daysAgo: number): CachedImageFile => ({ key, size: size * MB, mtime: now - daysAgo * DAY })

  it('keeps everything while under the cap and recent', () => {
    expect(imagesToEvict([file('a', 3, 1), file('b', 3, 2)], options)).toEqual([])
  })

  it('deletes images older than the maximum age', () => {
    expect(imagesToEvict([file('new', 1, 1), file('old', 1, 31)], options)).toEqual(['old'])
  })

  it('over the cap, deletes the oldest until under 80 % of it', () => {
    const files = [file('d', 3, 1), file('a', 3, 4), file('c', 3, 2), file('b', 3, 3)]
    // 12 Mo pour un maximum de 10 Mo : les deux plus anciennes partent (il reste 6 Mo ≤ 8 Mo).
    expect(imagesToEvict(files, options)).toEqual(['a', 'b'])
  })
})

describe('takeToken', () => {
  const rule = { capacity: 3, perMinute: 60 }

  it('allows a burst, then one request per refill interval', () => {
    const bucket = { tokens: rule.capacity, updated: 0 }
    expect([takeToken(bucket, rule, 0), takeToken(bucket, rule, 0), takeToken(bucket, rule, 0)]).toEqual([0, 0, 0])
    expect(takeToken(bucket, rule, 0)).toBe(1)
    expect(takeToken(bucket, rule, 1000)).toBe(0)
    expect(takeToken(bucket, rule, 1000)).toBe(1)
  })

  it('never refills past the capacity', () => {
    const bucket = { tokens: 0, updated: 0 }
    takeToken(bucket, rule, 60 * 60 * 1000)
    expect(bucket.tokens).toBe(rule.capacity - 1)
  })

  it('lets one visitor load 2,000 uncached covers at once (PNG export of a big list)', () => {
    const rule = RATE_RULES.imageFetch
    const bucket = { tokens: rule.capacity, updated: 0 }
    const refused = Array.from({ length: 2000 }, (_, i) => takeToken(bucket, rule, i * 5)).filter(wait => wait > 0)
    expect(refused).toEqual([])
  })

  it('keeps one visitor under the sources’ budgets', () => {
    // MangaUpdates nous accorde 60 requêtes par minute (upstream.ts) : un visiteur en a environ la
    // moitié.
    expect(RATE_RULES.search.perMinute).toBeLessThanOrEqual(30)
    expect(RATE_RULES.search.capacity).toBeLessThan(60)
  })
})

describe('security headers', () => {
  it('lets the browser reach the APIs and image CDNs it uses, nothing else', () => {
    expect(CONTENT_SECURITY_POLICY).toContain(`connect-src 'self' ${new URL(ANILIST_ENDPOINT).origin} ${new URL(KITSU_API).origin};`)
    for (const host of DIRECT_CORS_HOSTS) expect(CONTENT_SECURITY_POLICY).toContain(`https://${host}`)
    expect(CONTENT_SECURITY_POLICY).toContain(`frame-ancestors 'none'`)
    expect(CONTENT_SECURITY_POLICY).not.toContain('unsafe-eval')
    expect(SECURITY_HEADERS['X-Frame-Options']).toBe('DENY')
  })
})
