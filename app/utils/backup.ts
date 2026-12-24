/** La sauvegarde : toutes les listes du navigateur dans un seul fichier, et leur retour. */
import { z } from 'zod'
import { parseTierList } from '#shared/schemas/tierlist'
import type { TierList } from '#shared/types/tierlist'
import { plural } from '#shared/utils/text'
import { requestPersistentStorage, type TierMakerDb } from './db'
import { snapshotKey } from './history'
import { newId } from './ids'

export interface Backup {
  backupVersion: 1
  exportedBy: 'TierMaker'
  exportedAt: string
  lists: TierList[]
}

const backupSchema = z.object({ backupVersion: z.literal(1), lists: z.array(z.unknown()) })

export async function createBackup(db: TierMakerDb, now = new Date()): Promise<Backup> {
  return { backupVersion: 1, exportedBy: 'TierMaker', exportedAt: now.toISOString(), lists: await db.lists.toArray() }
}

/** Une sauvegarde, à la différence du fichier d'une seule liste. */
export function isBackup(data: unknown): boolean {
  return typeof data === 'object' && data !== null && 'backupVersion' in data
}

type RestoreResult =
  | { ok: false, error: string }
  | {
    ok: true
    added: number
    /** Listes déjà là à l'identique, laissées de côté. */
    present: number
    /** Titres des listes modifiées depuis : la version de la sauvegarde est ajoutée à côté. */
    changed: string[]
    unreadable: string[]
    repaired: number
  }

/**
 * Remet les listes d'une sauvegarde, sans jamais en remplacer une. Une liste retrouve son
 * identifiant et ses dates, sauf si cet identifiant est pris par une version différente.
 */
export async function restoreBackup(db: TierMakerDb, data: unknown): Promise<RestoreResult> {
  const backup = backupSchema.safeParse(data)
  if (!backup.success) return { ok: false, error: 'This backup was made by another version of the site.' }

  const result = { ok: true as const, added: 0, present: 0, changed: [] as string[], unreadable: [] as string[], repaired: 0 }
  // Tout ou rien : si la place manque en cours de route, aucune liste n'est ajoutée.
  await db.transaction('rw', db.lists, async () => {
    const stored = await db.lists.toArray()
    const ids = new Set(stored.map(list => list.id))
    // Relues comme celles du fichier, pour comparer des listes de même forme.
    const contents = new Set(stored.map(parseTierList).flatMap(parsed => parsed.ok ? [snapshotKey(parsed.list)] : []))
    const additions: TierList[] = []
    for (const [index, entry] of backup.data.lists.entries()) {
      const parsed = parseTierList(entry)
      if (!parsed.ok) {
        const title = z.object({ title: z.string().min(1) }).safeParse(entry)
        result.unreadable.push(title.success ? title.data.title.slice(0, 200) : `Tierlist ${index + 1}`)
        continue
      }
      const { list, repaired } = parsed
      if (contents.has(snapshotKey(list))) {
        result.present++
        continue
      }
      if (ids.has(list.id)) {
        result.changed.push(list.title)
        list.id = newId()
      }
      ids.add(list.id)
      if (repaired.length) result.repaired++
      additions.push(list)
    }
    await db.lists.bulkAdd(additions)
    result.added = additions.length
  })
  void requestPersistentStorage()
  return result
}

/** Au-delà, le message dépasserait l'écran : les titres suivants sont comptés. */
const MAX_NAMES = 5

/** Le message affiché après une restauration : ce qui est revenu, et ce qui ne l'est pas. */
export function restoreSummary({ added, present, changed, unreadable, repaired }: Extract<RestoreResult, { ok: true }>) {
  const names = (titles: string[]) =>
    titles.slice(0, MAX_NAMES).map(title => `“${title}”`).join(', ') + (titles.length > MAX_NAMES ? ` and ${titles.length - MAX_NAMES} more` : '')
  const details = [
    present && `${plural(present, 'tierlist')} ${present === 1 ? 'was' : 'were'} already here.`,
    changed.length && `Changed since the backup, so both versions are kept: ${names(changed)}.`,
    unreadable.length && `Could not be read: ${names(unreadable)}.`,
    repaired && 'Some inconsistent entries were fixed.',
  ].filter(Boolean)
  return {
    title: added ? `${plural(added, 'tierlist')} restored` : 'No tierlist restored',
    description: details.join(' ') || undefined,
  }
}
