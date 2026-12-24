import { describe, expect, it } from 'vitest'
import { movedItems, restoreSnapshot, sameSnapshot, takeSnapshot, typedField, withoutItem } from '../../app/utils/history'
import { addMedia, addTier, createTierList, moveItem, moveItemHorizontally, removeItem, removeTier } from '../../app/utils/tierlistOps'
import { media } from './fixtures'

/** Une liste de quatre œuvres : les deux premières dans le tier S, les autres dans la réserve. */
function sample() {
  const list = createTierList('novel', 'Test')
  const ids = ['1', '2', '3', '4'].map((id) => {
    const result = addMedia(list, media(id))
    if (result.status !== 'added') throw new Error('fixture')
    return result.item.id
  }) as [string, string, string, string]
  const tierS = list.tiers[0]!.id
  moveItem(list, ids[0], tierS)
  moveItem(list, ids[1], tierS)
  return { list, ids, tierS, before: takeSnapshot(list) }
}

describe('takeSnapshot and restoreSnapshot', () => {
  it('bring back works, tiers, title and settings, and keep the identity of the list', () => {
    const { list, ids, tierS, before } = sample()
    const expected = structuredClone(list)
    removeItem(list, ids[0])
    removeTier(list, tierS)
    list.title = 'Other'
    list.settings.itemSize = 'large'
    list.updatedAt = '2026-12-24T00:00:00.000Z'

    const restored = restoreSnapshot(list, before)
    expect(restored).toEqual({ ...expected, updatedAt: '2026-12-24T00:00:00.000Z' })
  })

  it('stay intact when the restored list changes', () => {
    const { list, ids, before } = sample()
    const restored = restoreSnapshot(list, before)
    removeItem(restored, ids[0])
    restored.tiers[0]!.label = 'God'
    restored.settings.showTitles = !restored.settings.showTitles
    expect(sameSnapshot(before, takeSnapshot(list))).toBe(true)
  })

  it('share the works, so that ids learnt later are kept', () => {
    const { list, ids, before } = sample()
    list.items[ids[2]]!.media.crossRefs.push({ provider: 'mal', id: '7' })
    expect(sameSnapshot(before, takeSnapshot(list))).toBe(true)
    expect(restoreSnapshot(list, before).items[ids[2]]!.media.crossRefs).toEqual([{ provider: 'mal', id: '7' }])
  })
})

describe('typedField', () => {
  it('names the only text that changed, so that typing makes one step', () => {
    const { list, tierS, before } = sample()
    list.title = 'T'
    expect(typedField(before, takeSnapshot(list))).toBe('title')
    list.title = before.title
    list.tiers[0]!.label = 'G'
    expect(typedField(before, takeSnapshot(list))).toBe(`label:${tierS}`)
    list.tiers[0]!.label = 'S'
    list.tiers[0]!.color = '#123456'
    expect(typedField(before, takeSnapshot(list))).toBe(`color:${tierS}`)
  })

  it('is null for a move, a new tier, or two texts at once', () => {
    const { list, ids, before } = sample()
    list.title = 'T'
    list.tiers[0]!.label = 'G'
    expect(typedField(before, takeSnapshot(list))).toBeNull()
    const moved = restoreSnapshot(list, before)
    moveItem(moved, ids[2], moved.tiers[1]!.id)
    expect(typedField(before, takeSnapshot(moved))).toBeNull()
    const added = restoreSnapshot(list, before)
    addTier(added)
    expect(typedField(before, takeSnapshot(added))).toBeNull()
  })
})

describe('movedItems', () => {
  it('finds a work that changed tier, was added or was removed', () => {
    const { list, ids, before } = sample()
    moveItem(list, ids[2], list.tiers[1]!.id)
    expect(movedItems(before, takeSnapshot(list))).toEqual([ids[2]])
    removeItem(list, ids[2])
    expect(movedItems(before, takeSnapshot(list))).toEqual([ids[2]])
    expect(movedItems(takeSnapshot(list), before)).toEqual([ids[2]])
  })

  it('finds every work of a deleted tier, and none when only a tier changed', () => {
    const { list, ids, tierS, before } = sample()
    list.tiers[1]!.label = 'Great'
    addTier(list)
    expect(movedItems(before, takeSnapshot(list))).toEqual([])
    removeTier(list, tierS)
    expect(movedItems(before, takeSnapshot(list))).toEqual([ids[0], ids[1]])
  })

  it('finds the work moved within its tier, in both directions', () => {
    const { list, ids, tierS } = sample()
    moveItem(list, ids[2], tierS)
    moveItem(list, ids[3], tierS)
    const before = takeSnapshot(list)
    moveItem(list, ids[0], tierS, 3)
    expect(movedItems(before, takeSnapshot(list))).toEqual([ids[0]])
    expect(movedItems(takeSnapshot(list), before)).toEqual([ids[0]])
  })

  it('prefers the focused work when two neighbours swapped', () => {
    const { list, ids, before } = sample()
    moveItemHorizontally(list, ids[0], 1)
    expect(movedItems(takeSnapshot(list), before, ids[0])).toEqual([ids[0]])
    expect(movedItems(takeSnapshot(list), before, ids[1])).toEqual([ids[1]])
  })
})

describe('withoutItem', () => {
  it('takes a work out of a snapshot, wherever it was', () => {
    const { ids, before } = sample()
    const ranked = withoutItem(before, ids[0])
    expect(ranked.tiers[0]!.itemIds).toEqual([ids[1]])
    expect(Object.keys(ranked.items)).toEqual([ids[1], ids[2], ids[3]])
    expect(withoutItem(before, ids[3]).unrankedItemIds).toEqual([ids[2]])
    expect(before.tiers[0]!.itemIds).toEqual([ids[0], ids[1]])
  })
})
