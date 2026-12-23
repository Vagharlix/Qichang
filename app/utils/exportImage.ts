/**
 * Export en image (PNG ou JPEG), dessinée sur un canvas 2D. Les bibliothèques qui capturent le DOM
 * (html2canvas, html-to-image) butent sur les images d'autres sites et sur les polices ; dessiner
 * nous-mêmes donne un résultat prévisible et permet de vérifier que chaque image a ses en-têtes
 * CORS avant de la poser sur le canvas.
 */
import type { TierItem, TierList } from '#shared/types/tierlist'
import { coverSrc, isCanvasSafe } from '#shared/utils/images'
import { SOURCES } from '#shared/utils/sources'
import { ITEM_SIZES, readableTextColor } from './tierPresets'
import { displayTitle } from './tierlistOps'

export type ImageFormat = 'png' | 'jpeg'
/** `auto` : PNG, sauf s'il pèse plus que `AUTO_PNG_MAX_BYTES` (grandes listes) : alors JPEG. */
export type ExportFormat = ImageFormat | 'auto'

export interface ImageExportOptions {
  format?: ExportFormat
  /** Pixels de l'image par pixel CSS. Baissé automatiquement pour les listes très hautes. */
  scale?: number
  /** Couvertures par ligne. Par défaut : la longueur du plus long tier, entre 5 et 10. */
  itemsPerRow?: number
  includeUnranked?: boolean
  /** Appelé à chaque couverture chargée (ou abandonnée). */
  onProgress?: (loaded: number, total: number) => void
  /** Remplacé dans les tests ; par défaut, charge la couverture par `coverSrc` avec CORS. */
  loadImage?: (coverUrl: string) => Promise<CanvasImageSource | null>
}

export interface ImageExportResult {
  blob: Blob
  format: ImageFormat
  width: number
  height: number
  /** Couvertures dessinées comme une case colorée, faute d'avoir pu être chargées. */
  missingCovers: number
  /** Présent quand `auto` a choisi le JPEG : la taille qu'aurait eue le PNG. */
  pngBytes?: number
}

/**
 * Les couvertures sont des photos : un PNG garde chaque pixel mais pèse environ 5 fois plus qu'un
 * JPEG de la même image (1 000 couvertures : 44 Mo contre 8 Mo). Au-delà de cette taille, `auto`
 * enregistre le JPEG, qui passe aussi sous la limite des messageries (Discord : 10 Mo).
 */
export const AUTO_PNG_MAX_BYTES = 8 * 1024 * 1024
/** Assez haute pour que les noms des tiers et les titres restent nets. */
export const JPEG_QUALITY = 0.9
export const FILE_EXTENSIONS: Record<ImageFormat, string> = { png: 'png', jpeg: 'jpg' }

/** Encode le canvas au format demandé ; `auto` essaie d'abord le PNG (rapide : 1 s environ au plus). */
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

/** Géométrie de l'image en pixels CSS ; pure, donc testée unitairement. */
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
  const names = [...providers].map(provider => SOURCES[provider].name).sort((a, b) => a.localeCompare(b))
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

/**
 * Coupe un texte en `maxLines` lignes au plus, larges de `maxWidth`, en coupant les mots sans
 * espaces (CJC).
 */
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
    // Un seul mot plus large que la ligne : le couper caractère par caractère.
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
  // Une image sans en-têtes CORS contaminerait le canvas et ferait échouer toBlob().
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

/** Dessine `image` comme `object-fit: cover` en CSS. */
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
  // En charger 16 à la fois au lieu de 8 n'a rien changé pour 1 000 couvertures : la limite est le
  // téléchargement.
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

  // Le fond est opaque, donc le JPEG n'y perd rien. toBlob() lève une SecurityError si une image
  // d'un autre site est passée sans CORS.
  const encoded = await encodeExport((type, quality) => canvasToBlob(canvas, type, quality), options.format ?? 'auto')
  return { ...encoded, width: canvas.width, height: canvas.height, missingCovers }
}
