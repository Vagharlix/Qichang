import type { TierList } from '#shared/types/tierlist'
import type { Backup } from './backup'
import { downloadBlob, fileNameFor } from './download'
import { listToCsv } from './exportCsv'

/** Le fichier JSON est la liste elle-même (voir shared/schemas/tierlist.ts), donc il se réimporte. */
function listToJson(list: TierList): string {
  return `${JSON.stringify({ ...list, exportedBy: 'TierMaker' }, null, 2)}\n`
}

export function downloadListJson(list: TierList) {
  downloadBlob(new Blob([listToJson(list)], { type: 'application/json' }), fileNameFor(list.title, 'json'))
}

export function downloadBackup(backup: Backup) {
  // Le format suédois est la date ISO, ici au jour de l'utilisateur.
  const day = new Date(backup.exportedAt).toLocaleDateString('sv-SE')
  downloadBlob(new Blob([JSON.stringify(backup)], { type: 'application/json' }), `tiermaker-backup-${day}.json`)
}

/** Assez pour une sauvegarde de centaines de grosses listes (1 000 œuvres : environ 0,6 Mo). */
const MAX_FILE_MB = 200

/** Lit un fichier JSON choisi par l'utilisateur ; lève une erreur lisible. */
export async function readJsonFile(file: File): Promise<unknown> {
  if (file.size > MAX_FILE_MB * 1024 * 1024) throw new Error(`This file is too large to be a tierlist (${MAX_FILE_MB} MB at most).`)
  const text = await file.text()
  try {
    return JSON.parse(text)
  }
  catch {
    throw new Error('This file is not valid JSON.')
  }
}

export function downloadListCsv(list: TierList) {
  downloadBlob(new Blob([listToCsv(list)], { type: 'text/csv;charset=utf-8' }), fileNameFor(list.title, 'csv'))
}
