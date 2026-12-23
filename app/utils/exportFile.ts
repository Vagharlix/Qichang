import type { TierList } from '#shared/types/tierlist'
import { downloadBlob, fileNameFor } from './download'
import { listToCsv } from './exportCsv'

/** Le fichier JSON est la liste elle-même (voir shared/schemas/tierlist.ts), donc il se réimporte. */
function listToJson(list: TierList): string {
  return `${JSON.stringify({ ...list, exportedBy: 'TierMaker' }, null, 2)}\n`
}

export function downloadListJson(list: TierList) {
  downloadBlob(new Blob([listToJson(list)], { type: 'application/json' }), fileNameFor(list.title, 'json'))
}

/** Lit un fichier JSON choisi par l'utilisateur ; lève une erreur lisible. */
export async function readJsonFile(file: File): Promise<unknown> {
  if (file.size > 20 * 1024 * 1024) throw new Error('This file is too large to be a tierlist (20 MB at most).')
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
