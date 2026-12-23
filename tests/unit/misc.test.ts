import { describe, expect, it } from 'vitest'
import { newId } from '../../app/utils/ids'
import { sourceNames, sourcesFor, sourceUrl } from '../../shared/utils/sources'
import { nextTierColor, readableTextColor, TIER_PALETTE } from '../../app/utils/tierPresets'

describe('newId', () => {
  it('returns UUID v4 strings', () => {
    expect(newId()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
  })

  it('works without crypto.randomUUID (plain HTTP hosting)', () => {
    // Cache la méthode du prototype, comme dans un contexte non sûr.
    Object.defineProperty(crypto, 'randomUUID', { value: undefined, configurable: true })
    try {
      const id = newId()
      expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
      expect(newId()).not.toBe(id)
    }
    finally {
      delete (crypto as { randomUUID?: unknown }).randomUUID
    }
  })
})

describe('tier colours', () => {
  it('picks black text on light colours and white on dark ones', () => {
    expect(readableTextColor('#ffff7f')).toBe('#000000')
    expect(readableTextColor('#1e1e2e')).toBe('#ffffff')
    expect(readableTextColor('not a colour')).toBe('#000000')
  })

  it('cycles through the palette', () => {
    expect(nextTierColor(TIER_PALETTE[0])).toBe(TIER_PALETTE[1])
    expect(nextTierColor(TIER_PALETTE.at(-1))).toBe(TIER_PALETTE[0])
    expect(nextTierColor('#123456')).toBe(TIER_PALETTE[0])
    expect(nextTierColor(undefined)).toBe(TIER_PALETTE[0])
  })
})

describe('sourcesFor', () => {
  it('gives the sources of a category, best first', () => {
    expect(sourcesFor('anime')).toEqual(['anilist', 'kitsu'])
    expect(sourcesFor('manga')).toEqual(['anilist', 'mangaupdates'])
    expect(sourcesFor('manhwa')).toEqual(['anilist', 'mangaupdates'])
    expect(sourcesFor('novel')).toEqual(['anilist', 'ranobedb', 'mangaupdates'])
  })
})

describe('sourceNames', () => {
  it('lists the sources in a sentence', () => {
    expect(sourceNames(['anilist'])).toBe('AniList')
    expect(sourceNames(['anilist', 'ranobedb', 'mangaupdates'])).toBe('AniList, RanobeDB and MangaUpdates')
    expect(sourceNames(['anilist', 'kitsu'], 'or')).toBe('AniList or Kitsu')
  })
})

describe('sourceUrl', () => {
  it('builds provider page links', () => {
    expect(sourceUrl({ provider: 'anilist', id: '94970' }, 'novel')).toBe('https://anilist.co/manga/94970')
    expect(sourceUrl({ provider: 'anilist', id: '1' }, 'anime')).toBe('https://anilist.co/anime/1')
    expect(sourceUrl({ provider: 'ranobedb', id: '3768' }, 'novel')).toBe('https://ranobedb.org/series/3768')
    expect(sourceUrl({ provider: 'custom', id: 'x' }, 'novel')).toBeNull()
  })

  it('uses the base-36 id for MangaUpdates (as returned by its API `url` field)', () => {
    expect(sourceUrl({ provider: 'mangaupdates', id: '27671893054' }, 'novel')).toBe('https://www.mangaupdates.com/series/cpn4pby')
    expect(sourceUrl({ provider: 'mangaupdates', id: 'abc' }, 'novel')).toBeNull()
  })
})
