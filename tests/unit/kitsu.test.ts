import { describe, expect, it } from 'vitest'
import { muCategory } from '../../server/utils/mangaupdates'
import { kitsuCategory, kitsuCrossRefs, kitsuToResult, kitsuUncoveredReason, type KitsuMapping, type KitsuMedia } from '../../app/utils/search/kitsu'
import { exactTitleMatch } from '../../app/utils/search/merge'
import type { SearchResult } from '../../shared/types/search'

// Réponses telles que Kitsu les sert (JSON:API), réduites aux champs demandés.
function kitsu(type: 'anime' | 'manga', subtype: string, attributes: Partial<KitsuMedia['attributes']> = {}, mappings: string[] = []): KitsuMedia {
  return {
    id: '11185',
    type,
    attributes: { canonicalTitle: 'Some title', subtype, ...attributes },
    relationships: { mappings: { data: mappings.map(id => ({ id })) } },
  }
}

function mapping(id: string, externalSite: string, externalId: string): KitsuMapping {
  return { id, type: 'mappings', attributes: { externalSite, externalId } }
}

describe('Kitsu', () => {
  it('sorts works into categories and names the ones no list holds', () => {
    expect(kitsuCategory(kitsu('anime', 'TV'))).toBe('anime')
    expect(kitsuCategory(kitsu('anime', 'special'))).toBe('anime')
    expect(kitsuCategory(kitsu('manga', 'oneshot'))).toBe('manga')
    expect(kitsuCategory(kitsu('manga', 'manhua'))).toBe('manhwa')
    expect(kitsuCategory(kitsu('manga', 'novel'))).toBe('novel')
    expect(kitsuCategory(kitsu('anime', 'music'))).toBeNull()
    expect(kitsuUncoveredReason(kitsu('anime', 'music'))).toBe('music')
    expect(kitsuUncoveredReason(kitsu('manga', 'doujin'))).toBe('doujinshi')
    expect(kitsuUncoveredReason(kitsu('manga', 'oel'))).toBe('region')
    expect(kitsuUncoveredReason(kitsu('anime', 'TV'))).toBeNull()
  })

  it('reads the MAL and AniList ids of the mappings that belong to the work', () => {
    const work = kitsu('anime', 'TV', {}, ['1', '2', '3'])
    const included = [
      mapping('1', 'myanimelist/anime', '22297'),
      mapping('2', 'anilist/anime', '20792'),
      mapping('3', 'thetvdb/series', '123'),
      mapping('9', 'myanimelist/anime', '1'),
    ]
    expect(kitsuCrossRefs(work, included)).toEqual([{ provider: 'mal', id: '22297' }, { provider: 'anilist', id: '20792' }])
  })

  it('maps a work to a search result', () => {
    const work = kitsu('anime', 'special', {
      canonicalTitle: 'Fate/stay night: Unlimited Blade Works - Prologue',
      titles: { en: 'Fate/stay night: Unlimited Blade Works Prologue', en_jp: 'Fate/stay night: Unlimited Blade Works - Prologue', ja_jp: 'Fate/stay night [Unlimited Blade Works] プロローグ' },
      startDate: '2014-10-04',
      ageRating: 'R',
      episodeCount: 1,
      status: 'finished',
      posterImage: { small: 'https://media.kitsu.app/anime/poster_images/8494/small.jpg' },
    }, ['1'])
    const result = kitsuToResult(work, 'anime', [mapping('1', 'myanimelist/anime', '27821')])
    expect(result.ref).toEqual({ provider: 'kitsu', id: '11185' })
    expect(result.crossRefs).toEqual([{ provider: 'mal', id: '27821' }])
    expect(result.title.fallback).toBe('Fate/stay night: Unlimited Blade Works Prologue')
    expect(result.title.native).toMatch(/プロローグ/)
    expect(result.year).toBe(2014)
    expect(result.format).toBe('Special')
    expect(result.isAdult).toBe(false)
    expect(result.coverUrl).toBe('https://media.kitsu.app/anime/poster_images/8494/small.jpg')
    expect(result.details?.facts).toEqual(['Finished', '1 episode'])
    expect(kitsuToResult(kitsu('anime', 'OVA', { ageRating: 'R18' }), 'anime').isAdult).toBe(true)
  })
})

describe('muCategory', () => {
  it('maps MangaUpdates types to categories', () => {
    expect(muCategory('Manga')).toBe('manga')
    expect(muCategory('Manhua')).toBe('manhwa')
    expect(muCategory('Novel')).toBe('novel')
    expect(muCategory('OEL')).toBeNull()
    expect(muCategory('Doujinshi')).toBeNull()
  })
})

describe('exactTitleMatch', () => {
  const result = (provider: 'anilist' | 'mangaupdates', id: string, category: SearchResult['category'], title: string, year: number, altTitles: string[] = []): SearchResult => ({
    ref: { provider, id }, crossRefs: [], category, title: { fallback: title }, coverUrl: '', isAdult: false, year, altTitles,
  })

  it('keeps the one candidate titled exactly so, once the works already found are set aside', () => {
    const manhwa = result('anilist', '119257', 'manhwa', 'Omniscient Reader', 2020, ['Omniscient Reader\'s Viewpoint'])
    const candidates = [
      result('mangaupdates', '1', 'manhwa', 'Omniscient Reader', 2020, ['Omniscient Reader\'s Viewpoint']),
      result('mangaupdates', '2', 'novel', 'Omniscient Reader\'s Viewpoint (Novel)', 2018),
      result('mangaupdates', '3', 'novel', 'Omniscient Reader\'s Viewpoint: Side Story', 2021),
    ]
    expect(exactTitleMatch('Omniscient Reader\'s Viewpoint', candidates, [manhwa])?.ref.id).toBe('2')
  })

  it('gives up when the title is ambiguous or matches nothing', () => {
    const candidates = [result('mangaupdates', '1', 'manga', 'Monster', 1994), result('mangaupdates', '2', 'manhwa', 'Monster', 2018)]
    expect(exactTitleMatch('Monster', candidates)).toBeNull()
    expect(exactTitleMatch('Monsters', candidates)).toBeNull()
    expect(exactTitleMatch('', candidates)).toBeNull()
  })
})
