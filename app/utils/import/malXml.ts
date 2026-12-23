/**
 * Exports de liste de MyAnimeList (Profile → Export lists) : du XML, souvent compressé. Le format
 * est plat et stable, donc lu avec des expressions régulières (qui marchent aussi hors du
 * navigateur, dans les tests).
 */
import { normalizeStatus, type ImportStatus } from './plan'

export interface MalEntry {
  malId: string
  title: string
  /** 0 à 10, 0 = pas de note */
  score: number
  status: ImportStatus | null
}

export interface MalExport {
  kind: 'anime' | 'manga'
  entries: MalEntry[]
}

const MAX_EXPORT_BYTES = 50 * 1024 * 1024

function decode(text: string): string {
  return text
    .replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, '$1')
    .replace(/&(lt|gt|quot|apos|amp|#\d+|#x[0-9a-f]+);/gi, (match, code: string) => {
      const named: Record<string, string> = { lt: '<', gt: '>', quot: '"', apos: '\'', amp: '&' }
      if (code[0] !== '#') return named[code.toLowerCase()] ?? match
      const value = code[1]?.toLowerCase() === 'x' ? Number.parseInt(code.slice(2), 16) : Number.parseInt(code.slice(1), 10)
      return Number.isFinite(value) && value > 0 && value <= 0x10FFFF ? String.fromCodePoint(value) : match
    })
    .trim()
}

function field(block: string, name: string): string {
  const match = new RegExp(`<${name}>([\\s\\S]*?)</${name}>`).exec(block)
  return match ? decode(match[1]!) : ''
}

export function parseMalExport(xml: string): MalExport {
  if (!/<myanimelist[\s>]/.test(xml)) throw new Error('This is not a MyAnimeList export (no <myanimelist> element).')
  const type = field(xml, 'user_export_type')
  const kind = type === '2' ? 'manga' : type === '1' ? 'anime' : xml.includes('<manga>') ? 'manga' : 'anime'
  const idTag = kind === 'anime' ? 'series_animedb_id' : 'manga_mangadb_id'
  const titleTag = kind === 'anime' ? 'series_title' : 'manga_title'
  const entries: MalEntry[] = []
  for (const block of xml.match(new RegExp(`<${kind}>[\\s\\S]*?</${kind}>`, 'g')) ?? []) {
    const malId = field(block, idTag)
    if (!/^\d+$/.test(malId)) continue
    const score = Number(field(block, 'my_score'))
    entries.push({
      malId,
      title: field(block, titleTag) || `MyAnimeList #${malId}`,
      score: Number.isFinite(score) && score >= 0 && score <= 10 ? score : 0,
      status: normalizeStatus(field(block, 'my_status')),
    })
  }
  return { kind, entries }
}

/** Texte d'un fichier d'export, décompressé au besoin (MyAnimeList sert du `.xml.gz`). */
export async function readMalFile(file: File): Promise<string> {
  if (file.size > MAX_EXPORT_BYTES) throw new Error('This file is too large for a list export.')
  const head = new Uint8Array(await file.slice(0, 2).arrayBuffer())
  const gzipped = head[0] === 0x1F && head[1] === 0x8B
  if (!gzipped) return file.text()
  if (typeof DecompressionStream === 'undefined') throw new Error('This browser cannot open .gz files: extract the .xml file first.')
  const stream = file.stream().pipeThrough(new DecompressionStream('gzip'))
  const text = await new Response(stream).text()
  if (text.length > MAX_EXPORT_BYTES) throw new Error('This file is too large for a list export.')
  return text
}
