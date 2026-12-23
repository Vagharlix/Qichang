import { describe, expect, it } from 'vitest'
import type { SearchResult } from '../../shared/types/search'
import { createWorkIndex, mergeResults, sameWork, toMediaSummary } from '../../app/utils/search/merge'

function result(provider: SearchResult['ref']['provider'], id: string, title: string, overrides: Partial<SearchResult> = {}): SearchResult {
  return {
    ref: { provider, id },
    crossRefs: [],
    category: 'novel',
    title: { fallback: title },
    coverUrl: '',
    isAdult: false,
    altTitles: [],
    ...overrides,
  }
}

describe('sameWork', () => {
  it('matches a shared id from another source', () => {
    const anilist = result('anilist', '99026', 'The Apothecary Diaries')
    const ranobe = result('ranobedb', '3768', 'Kusuriya', { crossRefs: [{ provider: 'anilist', id: '99026' }] })
    expect(sameWork(anilist, ranobe)).toBe(true)
  })

  it('never merges two entries of the same source', () => {
    expect(sameWork(result('anilist', '1', 'Overlord'), result('anilist', '2', 'Overlord'))).toBe(false)
  })

  it('does not merge works whose ids on a common source differ', () => {
    const ranobe = result('ranobedb', '5', 'Overlord', { crossRefs: [{ provider: 'anilist', id: '2' }] })
    expect(sameWork(result('anilist', '1', 'Overlord'), ranobe)).toBe(false)
  })

  it('matches titles across sources, alternative titles included', () => {
    const anilist = result('anilist', '1', 'Kusuriya no Hitorigoto', { year: 2014, altTitles: ['The Apothecary Diaries'] })
    expect(sameWork(anilist, result('mangaupdates', '9', 'THE APOTHECARY DIARIES', { year: 2011 }))).toBe(true)
    expect(sameWork(anilist, result('mangaupdates', '9', 'The Apothecary Diaries', { year: 2005 }))).toBe(false)
    expect(sameWork(anilist, result('ranobedb', '9', 'The Apothecary Diaries', { category: 'manga' }))).toBe(false)
  })

  it('needs close years for very short titles', () => {
    expect(sameWork(result('anilist', '1', '86', { year: 2017 }), result('ranobedb', '2', '86', { year: 2017 }))).toBe(true)
    expect(sameWork(result('anilist', '1', '86'), result('ranobedb', '2', '86'))).toBe(false)
  })

  it('compares works added by hand by their titles, as their ids are random', () => {
    const custom = (id: string, title: string, year?: number) => result('custom', id, title, { year })
    expect(sameWork(custom('a', 'My Web Novel', 2019), custom('b', 'my web novel'))).toBe(true)
    expect(sameWork(custom('a', 'My Web Novel'), custom('b', 'Another one'))).toBe(false)
  })
})

describe('mergeResults', () => {
  const anilist = [
    result('anilist', '99026', 'The Apothecary Diaries', { year: 2014, crossRefs: [{ provider: 'mal', id: '86769' }], details: { genres: ['Mystery'], crossRefs: [], facts: [] } }),
    result('anilist', '1', 'Something Else', { year: 2020 }),
  ]
  const ranobedb = [
    result('ranobedb', '3768', 'The Apothecary Diaries', { year: 2014, coverUrl: 'https://images.ranobedb.org/a.jpg', title: { fallback: 'The Apothecary Diaries', native: '薬屋のひとりごと' } }),
    result('ranobedb', '14147', 'The Apothecary Witch Turned Divorce Agent', { year: 2022 }),
  ]
  const mangaupdates = [
    result('mangaupdates', '42', 'Kusuriya no Hitorigoto', { year: 2011, altTitles: ['The Apothecary Diaries'], details: { description: 'From MU', genres: [], crossRefs: [], facts: [] } }),
  ]

  it('keeps one result per work, described by the best source, with the other ids', () => {
    const merged = mergeResults([anilist, ranobedb, mangaupdates])
    expect(merged.map(r => `${r.ref.provider}:${r.ref.id}`)).toEqual(['anilist:99026', 'anilist:1', 'ranobedb:14147'])
    const apothecary = merged[0]!
    expect(apothecary.crossRefs).toEqual([
      { provider: 'mal', id: '86769' },
      { provider: 'ranobedb', id: '3768' },
      { provider: 'mangaupdates', id: '42' },
    ])
    expect(apothecary.title.native).toBe('薬屋のひとりごと')
    // AniList n'avait pas de résumé : celui de MangaUpdates le remplace, les genres d'AniList
    // restent.
    expect(apothecary.details?.description).toBe('From MU')
    expect(apothecary.details?.genres).toEqual(['Mystery'])
  })

  it('drops loose matches of the secondary sources, not of the first one', () => {
    const merged = mergeResults([
      [result('anilist', '1', 'Mushoku Tensei: Redundant Reincarnation'), result('anilist', '2', 'Kumo desu ga')],
      [result('ranobedb', '3', 'Kizoku Tensei'), result('ranobedb', '4', 'Mushoku Tensei Special Book')],
    ], 'mushoku  tensei')
    expect(merged.map(r => r.ref.id)).toEqual(['1', '4', '2'])
  })

  it('ranks works known to several sources first among equal matches', () => {
    const merged = mergeResults([
      [result('anilist', '1', 'Mushoku Tensei: Redundant Reincarnation'), result('anilist', '2', 'Mushoku Tensei: Jobless Reincarnation')],
      [result('ranobedb', '3', 'Mushoku Tensei: Jobless Reincarnation')],
    ], 'mushoku tensei')
    expect(merged.map(r => r.ref.id)).toEqual(['2', '1'])
  })

  it('puts exact title matches first and does not touch its inputs', () => {
    const merged = mergeResults([anilist, ranobedb], 'the apothecary witch turned divorce agent')
    expect(merged[0]!.ref.id).toBe('14147')
    expect(anilist[0]!.crossRefs).toHaveLength(1)
  })
})

describe('createWorkIndex', () => {
  it('finds works by id and by title like sameWork', () => {
    const items = [
      { id: 'a', media: result('anilist', '99026', 'The Apothecary Diaries', { year: 2014 }) },
      { id: 'b', media: result('ranobedb', '5', 'Overlord', { crossRefs: [{ provider: 'anilist', id: '2' }] }) },
    ]
    const index = createWorkIndex(items, item => item.media)
    expect(index.find(result('mal', '1', 'x', { crossRefs: [{ provider: 'anilist', id: '2' }] }))?.id).toBe('b')
    expect(index.find(result('mangaupdates', '7', 'the apothecary diaries (novel)', { year: 2012 }))?.id).toBe('a')
    expect(index.find(result('anilist', '3', 'The Apothecary Diaries'))).toBeUndefined()
  })
})

describe('toMediaSummary', () => {
  it('keeps only what a list item stores', () => {
    const summary = toMediaSummary(result('ranobedb', '1', 'A', { year: 2001, altTitles: ['B'], details: { genres: [], crossRefs: [], facts: [] } }))
    expect(summary).toEqual({ ref: { provider: 'ranobedb', id: '1' }, crossRefs: [], category: 'novel', title: { fallback: 'A' }, coverUrl: '', isAdult: false, year: 2001 })
  })
})
