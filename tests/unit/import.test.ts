import { gzipSync } from 'node:zlib'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { addMedia, createTierList } from '../../app/utils/tierlistOps'
import { parseMalExport, readMalFile } from '../../app/utils/import/malXml'
import { normalizeStatus, otherCategoriesText, planImport, scoreBands, type ImportEntry } from '../../app/utils/import/plan'
import { resolveMalEntries } from '../../app/utils/import/sources'
import { media } from './fixtures'

const MAL_ANIME = `<?xml version="1.0" encoding="UTF-8" ?>
<myanimelist>
  <myinfo>
    <user_id>1</user_id>
    <user_name>someone</user_name>
    <user_export_type>1</user_export_type>
    <user_total_anime>3</user_total_anime>
  </myinfo>
  <anime>
    <series_animedb_id>5114</series_animedb_id>
    <series_title><![CDATA[Fullmetal Alchemist: Brotherhood]]></series_title>
    <series_type>TV</series_type>
    <series_episodes>64</series_episodes>
    <my_score>10</my_score>
    <my_status>Completed</my_status>
  </anime>
  <anime>
    <series_animedb_id>1</series_animedb_id>
    <series_title><![CDATA[Cowboy Bebop & Friends]]></series_title>
    <my_score>0</my_score>
    <my_status>Plan to Watch</my_status>
  </anime>
  <anime>
    <series_animedb_id>30</series_animedb_id>
    <series_title>Neon Genesis &amp; Evangelion</series_title>
    <my_score>7</my_score>
    <my_status>3</my_status>
  </anime>
</myanimelist>`

describe('parseMalExport', () => {
  it('reads ids, titles, scores and statuses of an anime export', () => {
    const exported = parseMalExport(MAL_ANIME)
    expect(exported.kind).toBe('anime')
    expect(exported.entries).toEqual([
      { malId: '5114', title: 'Fullmetal Alchemist: Brotherhood', score: 10, status: 'completed' },
      { malId: '1', title: 'Cowboy Bebop & Friends', score: 0, status: 'planning' },
      { malId: '30', title: 'Neon Genesis & Evangelion', score: 7, status: 'paused' },
    ])
  })

  it('reads a manga export', () => {
    const xml = `<myanimelist><myinfo><user_export_type>2</user_export_type></myinfo>
      <manga><manga_mangadb_id>2</manga_mangadb_id><manga_title><![CDATA[Berserk]]></manga_title><my_score>9</my_score><my_status>Reading</my_status></manga></myanimelist>`
    expect(parseMalExport(xml)).toEqual({ kind: 'manga', entries: [{ malId: '2', title: 'Berserk', score: 9, status: 'current' }] })
  })

  it('keeps brackets that end a CDATA title', () => {
    const xml = `<myanimelist><myinfo><user_export_type>1</user_export_type></myinfo>
      <anime><series_animedb_id>52034</series_animedb_id><series_title><![CDATA[[Oshi no Ko]]]></series_title><my_score>6</my_score><my_status>Completed</my_status></anime></myanimelist>`
    expect(parseMalExport(xml).entries[0]!.title).toBe('[Oshi no Ko]')
  })

  it('refuses other files', () => {
    expect(() => parseMalExport('<html></html>')).toThrow(/not a MyAnimeList export/)
  })

  it('opens gzipped exports, as MyAnimeList serves them', async () => {
    const file = new File([gzipSync(MAL_ANIME)], 'animelist.xml.gz')
    expect(parseMalExport(await readMalFile(file)).entries).toHaveLength(3)
    expect(await readMalFile(new File([MAL_ANIME], 'animelist.xml'))).toBe(MAL_ANIME)
  })
})

describe('normalizeStatus', () => {
  it('understands AniList and MyAnimeList statuses', () => {
    expect(normalizeStatus('REPEATING')).toBe('current')
    expect(normalizeStatus('On-Hold')).toBe('paused')
    expect(normalizeStatus('Plan to Read')).toBe('planning')
    expect(normalizeStatus('6')).toBe('planning')
    expect(normalizeStatus('dropped')).toBe('dropped')
    expect(normalizeStatus('???')).toBeNull()
  })
})

describe('scoreBands', () => {
  const list = createTierList('novel')

  it('splits the score range of the user between the tiers', () => {
    // Notes MyAnimeList de 5 à 10 sur six tiers : une note par tier.
    expect(scoreBands(list.tiers, [50, 60, 70, 80, 90, 100]).map(band => [band.label, band.min, band.max])).toEqual([
      ['S', 93, 100], ['A', 84, 92], ['B', 76, 83], ['C', 67, 75], ['D', 59, 66], ['F', 50, 58],
    ])
  })

  it('uses fewer tiers than there are distinct scores', () => {
    expect(scoreBands(list.tiers, [80, 81]).map(band => band.label)).toEqual(['S', 'A'])
    expect(scoreBands(list.tiers, [])).toEqual([])
  })
})

describe('planImport', () => {
  function entry(id: string, score: number | null, status: ImportEntry['status'] = 'completed', overrides = {}): ImportEntry {
    return { media: media(id, overrides), score, status }
  }

  it('puts everything in Unranked by default, best scores first', () => {
    const list = createTierList('novel')
    const plan = planImport(list, [entry('1', 60), entry('2', null), entry('3', 90)], { statuses: ['completed'], placement: 'unranked' })
    expect(plan.additions.map(addition => [addition.media.ref.id, addition.tierId])).toEqual([['3', null], ['1', null], ['2', null]])
    expect(plan.counts.unscored).toBe(1)
  })

  it('places by score when asked, unscored works staying in Unranked', () => {
    const list = createTierList('novel')
    const plan = planImport(list, [entry('1', 100), entry('2', 50), entry('3', null)], { statuses: ['completed'], placement: 'score' })
    const [s, , , , , f] = list.tiers
    expect(plan.additions.map(addition => addition.tierId)).toEqual([s!.id, f!.id, null])
    expect(plan.bands[0]!.count).toBe(1)
  })

  it('skips other categories, unchecked statuses and works already in the list', () => {
    const list = createTierList('novel')
    addMedia(list, media('1'))
    const plan = planImport(list, [
      entry('1', 80),
      entry('2', 80, 'planning'),
      entry('3', 80, 'completed', { category: 'manga' }),
      entry('4', 80, 'dropped'),
      entry('4', 70, 'dropped'),
    ], { statuses: ['completed', 'dropped'], placement: 'unranked' })
    expect(plan.additions.map(addition => addition.media.ref.id)).toEqual(['4'])
    expect(plan.counts).toMatchObject({ total: 5, otherCategory: 1, otherCategories: { manga: 1 }, filteredOut: 1, alreadyInList: 2 })
    expect(plan.counts.byStatus).toMatchObject({ completed: 1, planning: 1, dropped: 2 })
  })

  it('names the other categories, most common first', () => {
    expect(otherCategoriesText({ novel: 1, manhwa: 21 })).toBe('Manhwa / Manhua / Webtoon (21), Light novel / Web novel (1)')
    expect(otherCategoriesText({ manga: 0, anime: 2 })).toBe('Anime (2)')
  })
})

describe('resolveMalEntries', () => {
  afterEach(() => vi.unstubAllGlobals())

  const anime = (idMal: number, format: string) => ({
    id: idMal + 1000, idMal, type: 'ANIME', format, countryOfOrigin: 'JP', title: { romaji: `Work ${idMal}` }, coverImage: {},
  })
  /** La réponse de Kitsu aux correspondances : chaque identifiant MAL avec l'œuvre vers laquelle il pointe. */
  const kitsuMappings = (kind: 'anime' | 'manga', works: { malId: string, id: string, subtype: string, title: string }[]) => ({
    data: works.map(work => ({
      id: `m${work.id}`, type: 'mappings',
      attributes: { externalSite: `myanimelist/${kind}`, externalId: work.malId },
      relationships: { item: { data: { id: work.id, type: kind } } },
    })),
    included: works.map(work => ({ id: work.id, type: kind, attributes: { canonicalTitle: work.title, subtype: work.subtype } })),
  })
  const json = (body: unknown) => new Response(JSON.stringify(body))

  it('looks on Kitsu for the works AniList lacks, and sets apart those no tierlist holds', async () => {
    const fetch = vi.fn(async (url: string) => url.startsWith('https://kitsu.app/')
      ? json(kitsuMappings('anime', [{ malId: '3', id: '8494', subtype: 'special', title: 'Prologue' }, { malId: '4', id: '9000', subtype: 'music', title: 'Song' }]))
      : json({ data: { Page: { media: [anime(1, 'TV'), anime(2, 'MUSIC')] } } }))
    vi.stubGlobal('fetch', fetch)
    const stages: (string | undefined)[] = []
    const result = await resolveMalEntries('anime', [
      { malId: '1', title: 'Show', score: 8, status: 'completed' },
      { malId: '2', title: 'Clip', score: 7, status: 'completed' },
      { malId: '3', title: 'Prologue', score: 9, status: 'completed' },
      { malId: '4', title: 'Song', score: 0, status: null },
      { malId: '5', title: 'Nowhere', score: 0, status: null },
    ], progress => stages.push(progress.stage))
    expect(fetch).toHaveBeenCalledTimes(2)
    expect(String(fetch.mock.calls[1]![0])).toContain('filter%5BexternalId%5D=3%2C4%2C5')
    expect(stages).toContain('kitsu')
    expect(result.entries.map(entry => [entry.media.ref, entry.media.crossRefs, entry.score])).toEqual([
      [{ provider: 'anilist', id: '1001' }, [{ provider: 'mal', id: '1' }], 80],
      [{ provider: 'kitsu', id: '8494' }, [{ provider: 'mal', id: '3' }], 90],
    ])
    expect(result.uncovered).toEqual([
      { title: 'Clip', reason: 'music', url: 'https://myanimelist.net/anime/2' },
      { title: 'Song', reason: 'music', url: 'https://myanimelist.net/anime/4' },
    ])
    expect(result.missing.map(entry => entry.title)).toEqual(['Nowhere'])
  })

  it('finds what is left of a manga export on MangaUpdates by exact title', async () => {
    const manhwa = { id: 119257, idMal: 132214, type: 'MANGA', format: 'MANGA', countryOfOrigin: 'KR', title: { romaji: 'Jeonjijeok Dokja Sijeom', english: 'Omniscient Reader' }, synonyms: ['Omniscient Reader\'s Viewpoint'], startDate: { year: 2020 }, coverImage: {} }
    vi.stubGlobal('fetch', vi.fn(async (url: string) => url.startsWith('https://kitsu.app/')
      ? json({ data: [], included: [] })
      : json({ data: { Page: { media: [manhwa] } } })))
    const route = vi.fn(async (_path: string, options: { query: Record<string, string> }) => options.query.q === 'Omniscient Reader\'s Viewpoint'
      ? [
          { ref: { provider: 'mangaupdates', id: '1' }, crossRefs: [], category: 'manhwa', title: { fallback: 'Omniscient Reader' }, altTitles: ['Omniscient Reader\'s Viewpoint'], year: 2020, coverUrl: '', isAdult: false },
          { ref: { provider: 'mangaupdates', id: '2' }, crossRefs: [], category: 'novel', title: { fallback: 'Omniscient Reader\'s Viewpoint (Novel)' }, year: 2018, coverUrl: '', isAdult: false },
        ]
      : [])
    vi.stubGlobal('$fetch', route)
    const result = await resolveMalEntries('manga', [
      { malId: '132214', title: 'Omniscient Reader\'s Viewpoint', score: 9, status: 'current' },
      { malId: '143441', title: 'Omniscient Reader\'s Viewpoint', score: 10, status: 'completed' },
      { malId: '7', title: 'Unknown', score: 0, status: 'completed' },
    ], () => {})
    expect(route.mock.calls.map(call => call[1].query)).toEqual([
      { q: 'Omniscient Reader\'s Viewpoint', category: 'any' },
      { q: 'Unknown', category: 'any' },
    ])
    expect(result.entries.map(entry => [entry.media.ref.provider, entry.media.category, entry.score])).toEqual([
      ['anilist', 'manhwa', 90],
      ['mangaupdates', 'novel', 100],
    ])
    expect(result.missing.map(entry => entry.malId)).toEqual(['7'])
  })

  it('waits when our server asks to slow down, then goes on with the title lookups', async () => {
    vi.useFakeTimers()
    try {
      vi.stubGlobal('fetch', vi.fn(async (url: string) => url.startsWith('https://kitsu.app/')
        ? json({ data: [], included: [] })
        : json({ data: { Page: { media: [] } } })))
      let calls = 0
      const route = vi.fn(async (_path: string, options: { query: Record<string, string> }) => {
        calls++
        if (calls === 2) throw Object.assign(new Error('Too many requests'), { statusCode: 429, data: { data: { retryAfter: 2 } } })
        return [{ ref: { provider: 'mangaupdates', id: options.query.q }, crossRefs: [], category: 'manga', title: { fallback: options.query.q }, year: 2020, coverUrl: '', isAdult: false }]
      })
      vi.stubGlobal('$fetch', route)
      const waits: number[] = []
      const pending = resolveMalEntries('manga', [
        { malId: '1', title: 'First', score: 0, status: 'completed' },
        { malId: '2', title: 'Second', score: 0, status: 'completed' },
      ], (progress) => {
        if (progress.waiting) waits.push(progress.waiting)
      })
      await vi.runAllTimersAsync()
      const result = await pending
      expect(waits).toEqual([2, 1])
      expect(route).toHaveBeenCalledTimes(3)
      expect(result.entries.map(entry => entry.media.title.fallback)).toEqual(['First', 'Second'])
      expect(result.missing).toEqual([])
    }
    finally {
      vi.useRealTimers()
    }
  })

  it('leaves works missing when Kitsu fails', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => url.startsWith('https://kitsu.app/')
      ? new Response('', { status: 500 })
      : json({ data: { Page: { media: [] } } })))
    const result = await resolveMalEntries('anime', [{ malId: '3', title: 'Prologue', score: 0, status: 'completed' }], () => {})
    expect(result.missing.map(entry => entry.malId)).toEqual(['3'])
  })
})
