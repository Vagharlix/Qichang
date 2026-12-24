import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { QichangDb } from '../../app/utils/db'
import {
  createList, createSampleList, deleteList, duplicateList, importList, renameList, summarizeList,
} from '../../app/utils/library'

let db: QichangDb

beforeEach(() => {
  db = new QichangDb(`test-${Math.random()}`)
})

afterEach(async () => {
  await db.delete()
})

describe('library', () => {
  it('keeps the database of the former name, where the visitors have their lists', () => {
    expect(new QichangDb().name).toBe('tiermaker')
  })

  it('creates, renames, duplicates and deletes lists', async () => {
    const list = await createList(db, 'manhwa')
    expect(list.title).toBe('My manhwa tierlist')
    await renameList(db, list.id, '  Webtoons  ')
    expect((await db.lists.get(list.id))?.title).toBe('Webtoons')

    const copy = await duplicateList(db, list.id)
    expect(copy?.title).toBe('Webtoons (copy)')
    expect(copy?.id).not.toBe(list.id)
    expect(await db.lists.count()).toBe(2)

    await deleteList(db, list.id)
    expect(await db.lists.get(list.id)).toBeUndefined()
    expect(await db.lists.count()).toBe(1)
  })

  it('stores the sample with its 12 works in Unranked', async () => {
    const sample = await createSampleList(db)
    const stored = await db.lists.get(sample.id)
    expect(stored?.unrankedItemIds).toHaveLength(12)
    expect(summarizeList(stored!)).toMatchObject({ itemCount: 12, rankedCount: 0, category: 'novel' })
    expect(summarizeList(stored!).covers).toHaveLength(5)
  })

  it('imports a JSON list under a new id and refuses invalid data', async () => {
    const sample = await createSampleList(db)
    const exported = JSON.parse(JSON.stringify(await db.lists.get(sample.id)))
    const result = await importList(db, exported)
    expect(result.ok).toBe(true)
    expect(result.ok && result.list.id).not.toBe(sample.id)
    expect(await db.lists.count()).toBe(2)

    expect((await importList(db, { hello: 'world' })).ok).toBe(false)
    expect(await db.lists.count()).toBe(2)
  })
})
