import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createBackup, isBackup, restoreBackup, restoreSummary } from '../../app/utils/backup'
import { TierMakerDb } from '../../app/utils/db'
import { createList, createSampleList, deleteList, renameList } from '../../app/utils/library'

let db: TierMakerDb
let other: TierMakerDb

beforeEach(() => {
  db = new TierMakerDb(`test-${Math.random()}`)
  other = new TierMakerDb(`test-${Math.random()}`)
})

afterEach(async () => {
  await db.delete()
  await other.delete()
})

/** La sauvegarde telle qu'elle revient d'un fichier. */
const backupFile = async () => JSON.parse(JSON.stringify(await createBackup(db))) as { lists: Record<string, unknown>[] }

describe('backup', () => {
  it('brings every list back as it was, dates included', async () => {
    await createSampleList(db)
    await createList(db, 'manhwa', 'Webtoons')
    const file = await backupFile()
    expect(isBackup(file)).toBe(true)

    expect(await restoreBackup(other, file)).toMatchObject({ ok: true, added: 2, present: 0, changed: [], unreadable: [] })
    expect(await other.lists.orderBy('id').toArray()).toEqual(await db.lists.orderBy('id').toArray())
  })

  it('leaves out the lists already there, however many times it is restored', async () => {
    await createSampleList(db)
    const deleted = await createList(db, 'anime', 'Deleted since')
    const file = await backupFile()
    await deleteList(db, deleted.id)

    expect(await restoreBackup(db, file)).toMatchObject({ added: 1, present: 1 })
    expect(await db.lists.get(deleted.id)).toMatchObject({ title: 'Deleted since' })
    expect(await restoreBackup(db, file)).toMatchObject({ added: 0, present: 2 })
    expect(await db.lists.count()).toBe(2)
  })

  it('never replaces a list changed since the backup', async () => {
    const list = await createList(db, 'novel', 'Before')
    const file = await backupFile()
    await renameList(db, list.id, 'After')

    expect(await restoreBackup(db, file)).toMatchObject({ added: 1, changed: ['Before'] })
    expect((await db.lists.get(list.id))?.title).toBe('After')
    expect((await db.lists.toArray()).map(({ title }) => title).sort()).toEqual(['After', 'Before'])
    // La version de la sauvegarde est maintenant là : la restaurer encore n'en ajoute pas une autre.
    expect(await restoreBackup(db, file)).toMatchObject({ added: 0, present: 1 })
  })

  it('names the lists it cannot read and restores the others', async () => {
    await createList(db, 'anime', 'Good')
    const file = await backupFile()
    file.lists.push({ ...file.lists[0], id: 'broken', title: 'Broken', category: 'films' }, { hello: 'world' })

    expect(await restoreBackup(other, file)).toMatchObject({ added: 1, unreadable: ['Broken', 'Tierlist 3'] })
    expect(await other.lists.count()).toBe(1)
  })

  it('tells a backup from a single list, and refuses one it does not know', async () => {
    const list = await createList(db, 'anime')
    expect(isBackup(list)).toBe(false)
    expect(isBackup(null)).toBe(false)
    const file = { ...await backupFile(), backupVersion: 2 }
    expect(isBackup(file)).toBe(true)
    expect((await restoreBackup(other, file)).ok).toBe(false)
    expect(await other.lists.count()).toBe(0)
  })
})

describe('restoreSummary', () => {
  const nothing = { ok: true as const, added: 0, present: 0, changed: [], unreadable: [], repaired: 0 }

  it('says what came back and what did not', () => {
    expect(restoreSummary({ ...nothing, added: 4 })).toEqual({ title: '4 tierlists restored', description: undefined })
    expect(restoreSummary({ ...nothing, present: 1 })).toEqual({ title: 'No tierlist restored', description: '1 tierlist was already here.' })
    expect(restoreSummary({ ...nothing, added: 2, present: 3, changed: ['A'], unreadable: ['B', 'C'], repaired: 1 })).toEqual({
      title: '2 tierlists restored',
      description: '3 tierlists were already here. Changed since the backup, so both versions are kept: “A”. Could not be read: “B”, “C”. Some inconsistent entries were fixed.',
    })
    expect(restoreSummary({ ...nothing, unreadable: ['1', '2', '3', '4', '5', '6', '7'] }).description).toBe('Could not be read: “1”, “2”, “3”, “4”, “5” and 2 more.')
  })
})
