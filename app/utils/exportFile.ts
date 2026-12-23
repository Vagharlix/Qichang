import type { TierList } from '#shared/types/tierlist'
import { listToCsv } from './exportCsv'
import { downloadBlob, fileNameFor } from './exportImage'

/** The JSON file is the list itself (see shared/schemas/tierlist.ts), so it can be imported back. */
function listToJson(list: TierList): string {
  return `${JSON.stringify({ ...list, exportedBy: 'TierMaker' }, null, 2)}\n`
}

export function downloadListJson(list: TierList) {
  downloadBlob(new Blob([listToJson(list)], { type: 'application/json' }), fileNameFor(list.title, 'json'))
}

/** Read a JSON file chosen by the user; throws a readable error. */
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
