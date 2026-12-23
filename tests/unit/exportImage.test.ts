import { describe, expect, it } from 'vitest'
import { fileNameFor, formatBytes } from '../../app/utils/download'
import { AUTO_PNG_MAX_BYTES, computeExportLayout, encodeExport, JPEG_QUALITY, wrapText } from '../../app/utils/exportImage'
import { addMedia, createTierList, moveItem } from '../../app/utils/tierlistOps'
import { media } from './fixtures'

/** Chaque caractère fait 10 px de large. */
const measure = (text: string) => text.length * 10

describe('wrapText', () => {
  it('keeps short text on one line', () => {
    expect(wrapText(measure, 'Overlord', 100, 3)).toEqual(['Overlord'])
  })

  it('wraps on spaces', () => {
    expect(wrapText(measure, 'Spice and Wolf', 90, 3)).toEqual(['Spice and', 'Wolf'])
  })

  it('breaks words without spaces, such as Japanese titles', () => {
    expect(wrapText(measure, '転生したらスライムだった件', 50, 5)).toEqual(['転生したら', 'スライムだ', 'った件'])
  })

  it('adds an ellipsis when lines run out', () => {
    const lines = wrapText(measure, 'one two three four five', 50, 2)
    expect(lines).toHaveLength(2)
    expect(lines[1]!.endsWith('…')).toBe(true)
    expect(measure(lines[1]!)).toBeLessThanOrEqual(50)
  })
})

describe('computeExportLayout', () => {
  function sampleList(ranked: number, unranked: number) {
    const list = createTierList('novel', 'Layout')
    for (let i = 0; i < ranked + unranked; i++) {
      const result = addMedia(list, media(String(i), i % 2 ? { ref: { provider: 'ranobedb', id: String(i) } } : {}))
      if (result.status === 'added' && i < ranked) moveItem(list, result.item.id, list.tiers[0]!.id)
    }
    return list
  }

  it('fits the width to the longest tier, between 5 and 10 covers', () => {
    expect(computeExportLayout(sampleList(2, 0)).itemsPerRow).toBe(5)
    expect(computeExportLayout(sampleList(7, 0)).itemsPerRow).toBe(7)
    expect(computeExportLayout(sampleList(25, 0)).itemsPerRow).toBe(10)
  })

  it('wraps a long tier over several lines and stacks rows', () => {
    const layout = computeExportLayout(sampleList(25, 0))
    const [s, a] = layout.rows
    expect(s!.height).toBe(3 * layout.itemHeight)
    expect(a!.y).toBe(s!.y + s!.height + 1)
    expect(layout.rows).toHaveLength(6)
  })

  it('adds the unranked row only when asked and not empty', () => {
    const list = sampleList(1, 2)
    expect(computeExportLayout(list).rows).toHaveLength(6)
    const withReserve = computeExportLayout(list, { includeUnranked: true })
    expect(withReserve.rows.at(-1)!.label).toBe('Unranked')
    expect(computeExportLayout(sampleList(1, 0), { includeUnranked: true }).rows).toHaveLength(6)
  })

  it('credits only the providers whose covers are in the image', () => {
    expect(computeExportLayout(sampleList(1, 2)).credits).toBe('Data and covers: AniList')
    expect(computeExportLayout(sampleList(1, 2), { includeUnranked: true }).credits).toBe('Data and covers: AniList, RanobeDB')
    expect(computeExportLayout(sampleList(0, 0)).credits).toBe('')
  })
})

describe('fileNameFor', () => {
  it('slugifies the title', () => {
    expect(fileNameFor('Light novels (sample)', 'png')).toBe('light-novels-sample.png')
    expect(fileNameFor('Café — 2026!', 'json')).toBe('cafe-2026.json')
    expect(fileNameFor('狼と香辛料', 'png')).toBe('tierlist.png')
  })
})

describe('encodeExport', () => {
  /** Un faux encodeur de canvas : le PNG et le JPEG pèsent ce que dit le test. */
  function encoder(pngBytes: number, jpegBytes: number) {
    const calls: [string, number | undefined][] = []
    const encode = async (type: string, quality?: number) => {
      calls.push([type, quality])
      return new Blob([new Uint8Array(type === 'image/png' ? pngBytes : jpegBytes)], { type })
    }
    return { encode, calls }
  }

  it('keeps the PNG of a normal list', async () => {
    const { encode, calls } = encoder(3_000_000, 600_000)
    const result = await encodeExport(encode, 'auto')
    expect(result.format).toBe('png')
    expect(result.pngBytes).toBeUndefined()
    expect(calls).toEqual([['image/png', undefined]])
  })

  it('switches to JPEG when the PNG would be too heavy, and says how heavy', async () => {
    const { encode, calls } = encoder(AUTO_PNG_MAX_BYTES + 1, 1_500_000)
    const result = await encodeExport(encode, 'auto')
    expect(result).toMatchObject({ format: 'jpeg', pngBytes: AUTO_PNG_MAX_BYTES + 1 })
    expect(result.blob.type).toBe('image/jpeg')
    expect(calls).toEqual([['image/png', undefined], ['image/jpeg', JPEG_QUALITY]])
  })

  it('keeps the PNG if the JPEG is not lighter', async () => {
    const { encode } = encoder(AUTO_PNG_MAX_BYTES + 1, AUTO_PNG_MAX_BYTES + 2)
    expect((await encodeExport(encode, 'auto')).format).toBe('png')
  })

  it('obeys an explicit format, however heavy', async () => {
    const png = encoder(50_000_000, 8_000_000)
    expect((await encodeExport(png.encode, 'png')).format).toBe('png')
    expect(png.calls).toHaveLength(1)
    const jpeg = encoder(50_000_000, 8_000_000)
    expect((await encodeExport(jpeg.encode, 'jpeg')).format).toBe('jpeg')
    expect(jpeg.calls).toEqual([['image/jpeg', JPEG_QUALITY]])
  })
})

describe('formatBytes', () => {
  it('rounds to a readable size', () => {
    expect(formatBytes(120)).toBe('1 KB')
    expect(formatBytes(820_400)).toBe('820 KB')
    expect(formatBytes(7_900_000)).toBe('7.9 MB')
    expect(formatBytes(44_446_348)).toBe('44 MB')
  })
})
