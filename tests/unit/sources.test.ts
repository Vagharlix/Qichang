import { describe, expect, it } from 'vitest'
import { muDescription, muToResult, type MuSearchResponse } from '../../server/utils/mangaupdates'
import { rdToDetails, rdToResult, type RdSeries } from '../../server/utils/ranobedb'
import { aniListToResult, buildSearchQuery, categoryOf, interleave, retryDelay, uncoveredReason, type AniListMedia } from '../../app/utils/search/anilist'
import fixtures from './sourceFixtures.json'

const muSearch = fixtures.muSearch as MuSearchResponse
const rdSearch = fixtures.rdSearch as { series: RdSeries[] }
const rdSeries = fixtures.rdSeries as RdSeries

describe('MangaUpdates', () => {
  it('maps a search hit to a novel without the "(Novel)" suffix', () => {
    const hit = muSearch.results![0]!
    const result = muToResult(hit.record, hit.hit_title)
    expect(result.ref).toEqual({ provider: 'mangaupdates', id: '27671893054' })
    expect(result.title.fallback).toBe('Lord of Mysteries')
    expect(result.category).toBe('novel')
    expect(result.year).toBe(2018)
    expect(result.coverUrl).toBe('https://cdn.mangaupdates.com/image/i409427.png')
    expect(result.details?.genres).toContain('Fantasy')
  })

  it('keeps the alternative title the search matched', () => {
    const hit = muSearch.results![1]!
    expect(muToResult(hit.record, hit.hit_title).altTitles).toContain('Mysteries of the Earthsea')
  })

  it('keeps the synopsis, not the link blocks', () => {
    const description = muDescription(muSearch.results![0]!.record.description)!
    expect(description).toMatch(/^From Yen Press:\nIn the storm of steam and machinery/)
    expect(description).not.toMatch(/Qidian|Official Translations|https?:/)
    expect(muDescription('Story.\n\n[Novel](http://example.com/1)\n\n[This is a note.]')).toBe('Story.')
  })
})

describe('RanobeDB', () => {
  it('maps a search hit with its titles, year and cover', () => {
    const result = rdToResult(rdSearch.series[0]!)
    expect(result).toMatchObject({
      ref: { provider: 'ranobedb', id: '3768' },
      title: { english: 'The Apothecary Diaries', romaji: 'Kusuriya no Hitorigoto', native: '薬屋のひとりごと' },
      coverUrl: 'https://images.ranobedb.org/XXBabd2etPCV3U1L.jpg',
      countryOfOrigin: 'JP',
      year: 2014,
      crossRefs: [],
    })
  })

  it('reads the AniList and MAL ids, genres and summary of a series page', () => {
    const details = rdToDetails(rdSeries)
    expect(details.crossRefs).toEqual([{ provider: 'anilist', id: '99026' }, { provider: 'mal', id: '86769' }])
    expect(details.genres).toEqual(expect.arrayContaining(['Drama', 'Mystery']))
    expect(details.description).toMatch(/^In the East is a land ruled by an emperor/)
    expect(details.description).not.toMatch(/From J-Novel Club|\[|\]\(/)
    expect(details.facts).toContain('Ongoing')
    expect(rdToResult(rdSeries).crossRefs).toHaveLength(2)
  })
})

describe('AniList', () => {
  const media: AniListMedia = {
    id: 105398, idMal: 121496, type: 'MANGA', format: 'MANGA', countryOfOrigin: 'KR', isAdult: false,
    status: 'FINISHED', chapters: 201, volumes: null,
    startDate: { year: 2018 },
    title: { romaji: 'Na Honjaman Level Up', english: 'Solo Leveling', native: '나 혼자만 레벨업' },
    synonyms: ['Only I Level Up', null],
    coverImage: { large: 'https://s4.anilist.co/file/anilistcdn/media/manga/cover/medium/bx105398.jpg', color: '#e4a143' },
    description: 'E-class hunter Jinwoo Sung…<br>(Source: Webtoon)',
    genres: ['Action'],
  }

  it('maps a media to a result with its MAL id and details', () => {
    const result = aniListToResult(media, 'manhwa')
    expect(result.ref).toEqual({ provider: 'anilist', id: '105398' })
    expect(result.crossRefs).toEqual([{ provider: 'mal', id: '121496' }])
    expect(result.format).toBe('Manhwa')
    expect(result.altTitles).toEqual(['Only I Level Up'])
    expect(result.details?.facts).toEqual(['Finished', '201 chapters'])
    expect(result.details?.description).toBe('E-class hunter Jinwoo Sung…\n(Source: Webtoon)')
  })

  it('sorts AniList entries into our categories', () => {
    expect(categoryOf(media)).toBe('manhwa')
    expect(categoryOf({ ...media, countryOfOrigin: 'CN' })).toBe('manhwa')
    expect(categoryOf({ ...media, countryOfOrigin: 'JP' })).toBe('manga')
    expect(categoryOf({ ...media, countryOfOrigin: 'US' })).toBeNull()
    expect(categoryOf({ ...media, format: 'NOVEL', countryOfOrigin: 'KR' })).toBe('novel')
    expect(categoryOf({ ...media, type: 'ANIME', format: 'ONA', countryOfOrigin: 'CN' })).toBe('anime')
    expect(categoryOf({ ...media, type: 'ANIME', format: 'MUSIC' })).toBeNull()
  })

  it('says why an entry fits no category', () => {
    expect(uncoveredReason(media)).toBeNull()
    expect(uncoveredReason({ ...media, type: 'ANIME', format: 'MUSIC' })).toBe('music')
    expect(uncoveredReason({ ...media, countryOfOrigin: 'US' })).toBe('region')
  })

  it('asks for the three manhwa countries in one request', () => {
    const { query, aliases } = buildSearchQuery('manhwa')
    expect(aliases).toEqual(['kr', 'cn', 'tw'])
    expect(query.match(/Page\(/g)).toHaveLength(3)
    expect(buildSearchQuery('novel').query).toContain('format_in: [NOVEL]')
    expect(buildSearchQuery('manga').query).toContain('countryOfOrigin: JP')
  })

  it('reads the wait after a 429 from the headers scripts can see', () => {
    const now = 1_000_000_000_000
    expect(retryDelay(new Headers({ 'Retry-After': '12' }), now)).toBe(12)
    expect(retryDelay(new Headers({ 'X-RateLimit-Reset': String(now / 1000 + 30) }), now)).toBe(30)
    expect(retryDelay(new Headers(), now)).toBe(60)
  })

  it('interleaves pages', () => {
    expect(interleave([[1, 2, 3], [10], [20, 21]])).toEqual([1, 10, 20, 2, 21, 3])
  })
})
