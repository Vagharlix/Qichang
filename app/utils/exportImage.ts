/**
 * Image export (PNG or JPEG) drawn by hand on a 2D canvas. Libraries that screenshot the DOM
 * (html2canvas, html-to-image) choke on cross-origin images and web fonts; drawing ourselves keeps
 * the output predictable and lets us check every image is CORS-clean before it reaches the canvas.
 */
import type { TierItem, TierList } from '#shared/types/tierlist'
import { coverSrc, isCanvasSafe } from '#shared/utils/images'
import { PROVIDER_NAMES } from './providers'
import { ITEM_SIZES, readableTextColor } from './tierPresets'
import { displayTitle } from './tierlistOps'

export type ImageFormat = 'png' | 'jpeg'
/** `auto`: PNG, unless it would be heavier than `AUTO_PNG_MAX_BYTES` (big lists): then JPEG. */
export type ExportFormat = ImageFormat | 'auto'

export interface ImageExportOptions {
  format?: ExportFormat
  /** Device pixels per CSS pixel. Lowered automatically for very tall lists. */
  scale?: number
  /** Covers per line. Default: the longest tier's length, between 5 and 10. */
  itemsPerRow?: number
  includeUnranked?: boolean
  /** Called each time a cover is loaded (or given up on). */
  onProgress?: (loaded: number, total: number) => void
  /** Injected in tests; defaults to loading the cover through `coverSrc` with CORS. */
  loadImage?: (coverUrl: string) => Promise<CanvasImageSource | null>
}

export interface ImageExportResult {
  blob: Blob
  format: ImageFormat
  width: number
  height: number
  /** Covers drawn as a placeholder because they could not be loaded. */
  missingCovers: number
  /** Set when `auto` chose JPEG: the size the PNG would have had. */
  pngBytes?: number
}

/**
 * Covers are photos: a PNG keeps every pixel but weighs about 5 times more than a JPEG of the
 * same image (1,000 covers: 44 MB against 8 MB). Above this size, `auto` saves the JPEG, which
 * also fits the upload limits of chat apps (Discord: 10 MB).
 */
export const AUTO_PNG_MAX_BYTES = 8 * 1024 * 1024
/** High enough that tier labels and titles stay sharp. */
export const JPEG_QUALITY = 0.9
export const FILE_EXTENSIONS: Record<ImageFormat, string> = { png: 'png', jpeg: 'jpg' }

/** Encodes the canvas in the asked format; `auto` tries PNG first (fast: about 1 s at most). */
export async function encodeExport(
  encode: (type: string, quality?: number) => Promise<Blob>,
  format: ExportFormat,
): Promise<{ blob: Blob, format: ImageFormat, pngBytes?: number }> {
  if (format === 'jpeg') return { blob: await encode('image/jpeg', JPEG_QUALITY), format: 'jpeg' }
  const png = await encode('image/png')
  if (format === 'png' || png.size <= AUTO_PNG_MAX_BYTES) return { blob: png, format: 'png' }
  const jpeg = await encode('image/jpeg', JPEG_QUALITY)
  return jpeg.size < png.size ? { blob: jpeg, format: 'jpeg', pngBytes: png.size } : { blob: png, format: 'png' }
}

/** "820 KB", "7.9 MB", "44 MB". */
export function formatBytes(bytes: number): string {
  if (bytes < 1000 * 1000) return `${Math.max(1, Math.round(bytes / 1000))} KB`
  const mb = bytes / (1000 * 1000)
  return `${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB`
}

const FONT = '"Inter Variable", ui-sans-serif, system-ui, sans-serif'
const PADDING = 16
const HEADER_HEIGHT = 44
const FOOTER_HEIGHT = 30
const LABEL_WIDTH = 100
const MAX_CANVAS_SIDE = 16_000
const COLORS = {
  background: '#18181b',
  rowBackground: '#27272a',
  separator: '#18181b',
  text: '#fafafa',
  muted: '#a1a1aa',
  placeholder: '#3f3f46',
  unranked: '#52525b',
}

interface LayoutRow {
  label: string
  color: string
  items: TierItem[]
  y: number
  height: number
}

export interface ExportLayout {
  width: number
  height: number
  itemWidth: number
  itemHeight: number
  itemsPerRow: number
  rows: LayoutRow[]
  credits: string
}

/** Geometry of the image in CSS pixels; pure, so it is unit tested. */
export function computeExportLayout(list: TierList, options: Pick<ImageExportOptions, 'itemsPerRow' | 'includeUnranked'> = {}): ExportLayout {
  const { width: itemWidth, height: itemHeight } = ITEM_SIZES[list.settings.itemSize]
  const resolve = (ids: string[]) => ids.map(id => list.items[id]).filter((item): item is TierItem => !!item)

  const sources: { label: string, color: string, items: TierItem[] }[] = list.tiers.map(tier => ({
    label: tier.label, color: tier.color, items: resolve(tier.itemIds),
  }))
  if (options.includeUnranked && list.unrankedItemIds.length) {
    sources.push({ label: 'Unranked', color: COLORS.unranked, items: resolve(list.unrankedItemIds) })
  }

  const longest = Math.max(0, ...sources.map(source => source.items.length))
  const itemsPerRow = Math.max(1, options.itemsPerRow ?? Math.min(10, Math.max(5, longest)))

  let y = PADDING + HEADER_HEIGHT
  const rows = sources.map((source) => {
    const lines = Math.max(1, Math.ceil(source.items.length / itemsPerRow))
    const row: LayoutRow = { ...source, y, height: lines * itemHeight }
    y += row.height + 1
    return row
  })

  const providers = new Set(rows.flatMap(row => row.items.map(item => item.media.ref.provider)))
  providers.delete('custom')
  const names = [...providers].map(p => PROVIDER_NAMES[p]).sort((a, b) => a.localeCompare(b))
  const credits = names.length ? `Data and covers: ${names.join(', ')}` : ''

  return {
    width: PADDING * 2 + LABEL_WIDTH + itemsPerRow * itemWidth,
    height: y - 1 + FOOTER_HEIGHT + PADDING,
    itemWidth,
    itemHeight,
    itemsPerRow,
    rows,
    credits,
  }
}

/** Split text into at most `maxLines` lines that fit `maxWidth`, breaking words without spaces (CJK). */
export function wrapText(measure: (text: string) => number, text: string, maxWidth: number, maxLines: number): string[] {
  const lines: string[] = []
  let current = ''
  const tokens = text.split(/(\s+)/).filter(Boolean)
  const push = (line: string) => lines.push(line.trim())

  for (const token of tokens) {
    const candidate = current + token
    if (measure(candidate.trim()) <= maxWidth) {
      current = candidate
      continue
    }
    if (current.trim()) push(current)
    current = /^\s+$/.test(token) ? '' : token
    // A single token wider than the line: break it character by character.
    while (measure(current) > maxWidth && current.length > 1) {
      let cut = current.length - 1
      while (cut > 1 && measure(current.slice(0, cut)) > maxWidth) cut--
      push(current.slice(0, cut))
      current = current.slice(cut)
    }
  }
  if (current.trim()) push(current)

  if (lines.length <= maxLines) return lines
  const kept = lines.slice(0, maxLines)
  let last = `${kept[maxLines - 1]}…`
  while (measure(last) > maxWidth && last.length > 1) last = `${last.slice(0, -2)}…`
  kept[maxLines - 1] = last
  return kept
}

function loadCover(coverUrl: string): Promise<HTMLImageElement | null> {
  // An image without CORS headers would taint the canvas and make toBlob() throw.
  if (!isCanvasSafe(coverUrl)) return Promise.resolve(null)
  return new Promise((resolve) => {
    const image = new Image()
    const timer = setTimeout(() => {
      image.src = ''
      resolve(null)
    }, 15_000)
    image.crossOrigin = 'anonymous'
    image.onload = () => {
      clearTimeout(timer)
      resolve(image)
    }
    image.onerror = () => {
      clearTimeout(timer)
      resolve(null)
    }
    image.src = coverSrc(coverUrl)
  })
}

async function mapWithConcurrency<T, R>(values: T[], limit: number, fn: (value: T) => Promise<R>): Promise<R[]> {
  const results = Array.from<R>({ length: values.length })
  let next = 0
  const worker = async () => {
    while (next < values.length) {
      const index = next++
      results[index] = await fn(values[index]!)
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, values.length) }, worker))
  return results
}

function imageSize(image: CanvasImageSource): { width: number, height: number } {
  if (image instanceof HTMLImageElement) return { width: image.naturalWidth, height: image.naturalHeight }
  const { width, height } = image as { width: number | SVGAnimatedLength, height: number | SVGAnimatedLength }
  return { width: Number(width), height: Number(height) }
}

/** Draw `image` like CSS `object-fit: cover`. */
function drawCover(ctx: CanvasRenderingContext2D, image: CanvasImageSource, x: number, y: number, w: number, h: number) {
  const size = imageSize(image)
  if (!size.width || !size.height) return
  const ratio = Math.max(w / size.width, h / size.height)
  const sw = w / ratio
  const sh = h / ratio
  ctx.drawImage(image, (size.width - sw) / 2, (size.height - sh) / 2, sw, sh, x, y, w, h)
}

function drawLines(ctx: CanvasRenderingContext2D, lines: string[], centerX: number, centerY: number, lineHeight: number) {
  const top = centerY - ((lines.length - 1) * lineHeight) / 2
  lines.forEach((line, index) => ctx.fillText(line, centerX, top + index * lineHeight))
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('The browser could not encode the image.')), type, quality)
  })
}

export async function exportTierListImage(list: TierList, options: ImageExportOptions = {}): Promise<ImageExportResult> {
  const layout = computeExportLayout(list, options)
  const scale = Math.min(options.scale ?? 2, MAX_CANVAS_SIDE / layout.width, MAX_CANVAS_SIDE / layout.height)
  const { itemWidth, itemHeight, itemsPerRow } = layout
  const language = list.settings.titleLanguage

  await document.fonts?.load(`600 16px ${FONT}`).catch(() => undefined)

  const allItems = layout.rows.flatMap(row => row.items)
  const load = options.loadImage ?? loadCover
  let loaded = 0
  options.onProgress?.(0, allItems.length)
  // Loading 16 at a time instead of 8 changed nothing for 1,000 covers: the download is the limit.
  const images = await mapWithConcurrency(allItems, 8, async (item) => {
    const image = await load(item.media.coverUrl).catch(() => null)
    options.onProgress?.(++loaded, allItems.length)
    return image
  })
  const imageByItem = new Map(allItems.map((item, index) => [item.id, images[index] ?? null]))

  const canvas = document.createElement('canvas')
  canvas.width = Math.round(layout.width * scale)
  canvas.height = Math.round(layout.height * scale)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas 2D is not available in this browser.')
  ctx.scale(scale, scale)
  ctx.textBaseline = 'middle'

  ctx.fillStyle = COLORS.background
  ctx.fillRect(0, 0, layout.width, layout.height)

  ctx.fillStyle = COLORS.text
  ctx.textAlign = 'left'
  ctx.font = `600 20px ${FONT}`
  const [heading = ''] = wrapText(t => ctx.measureText(t).width, list.title, layout.width - PADDING * 2, 1)
  ctx.fillText(heading, PADDING, PADDING + HEADER_HEIGHT / 2 - 4)

  let missingCovers = 0
  const gridX = PADDING + LABEL_WIDTH
  const gridWidth = itemsPerRow * itemWidth

  for (const row of layout.rows) {
    ctx.fillStyle = row.color
    ctx.fillRect(PADDING, row.y, LABEL_WIDTH, row.height)
    ctx.fillStyle = COLORS.rowBackground
    ctx.fillRect(gridX, row.y, gridWidth, row.height)

    ctx.fillStyle = readableTextColor(row.color)
    ctx.textAlign = 'center'
    const short = row.label.length <= 3
    ctx.font = short ? `700 30px ${FONT}` : `600 15px ${FONT}`
    const labelLines = wrapText(t => ctx.measureText(t).width, row.label, LABEL_WIDTH - 12, Math.max(1, Math.floor(row.height / 19)))
    drawLines(ctx, labelLines, PADDING + LABEL_WIDTH / 2, row.y + row.height / 2, short ? 34 : 19)

    row.items.forEach((item, index) => {
      const x = gridX + (index % itemsPerRow) * itemWidth
      const y = row.y + Math.floor(index / itemsPerRow) * itemHeight
      const title = displayTitle(item.media, language)
      const image = imageByItem.get(item.id)

      if (image) {
        drawCover(ctx, image, x, y, itemWidth, itemHeight)
      }
      else {
        missingCovers++
        ctx.fillStyle = item.media.coverColor ?? COLORS.placeholder
        ctx.fillRect(x, y, itemWidth, itemHeight)
      }

      if (!image || list.settings.showTitles) {
        ctx.font = `500 10px ${FONT}`
        const lines = wrapText(t => ctx.measureText(t).width, title, itemWidth - 6, image ? 3 : 6)
        const boxHeight = lines.length * 12 + 4
        ctx.fillStyle = 'rgba(0, 0, 0, 0.75)'
        if (image) ctx.fillRect(x, y + itemHeight - boxHeight, itemWidth, boxHeight)
        else ctx.fillRect(x, y, itemWidth, itemHeight)
        ctx.fillStyle = '#ffffff'
        ctx.textAlign = 'center'
        drawLines(ctx, lines, x + itemWidth / 2, image ? y + itemHeight - boxHeight / 2 : y + itemHeight / 2, 12)
      }
    })
  }

  const footerY = layout.height - PADDING - FOOTER_HEIGHT / 2 + 4
  ctx.font = `400 12px ${FONT}`
  ctx.fillStyle = COLORS.muted
  ctx.textAlign = 'left'
  ctx.fillText('Made with TierMaker', PADDING, footerY)
  ctx.textAlign = 'right'
  ctx.fillText(layout.credits, layout.width - PADDING, footerY)

  // The background is opaque, so JPEG loses nothing there. toBlob() throws a SecurityError if a
  // cross-origin image slipped through without CORS.
  const encoded = await encodeExport((type, quality) => canvasToBlob(canvas, type, quality), options.format ?? 'auto')
  return { ...encoded, width: canvas.width, height: canvas.height, missingCovers }
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

export function fileNameFor(title: string, extension: string): string {
  const slug = title.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60)
  return `${slug || 'tierlist'}.${extension}`
}
