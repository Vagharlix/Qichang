/**
 * Œuvres ajoutées à la main, en dernier recours quand aucune source ne connaît une œuvre : un
 * titre, parfois une année, et parfois une couverture choisie sur l'ordinateur, réduite et gardée
 * dans la liste en data URL.
 */
import type { Category, MediaSummary } from '#shared/types/tierlist'
import { isDataCover } from '#shared/utils/images'
import { newId } from './ids'

/** Taille de la couverture gardée : assez pour le plus grand affichage et l'export PNG. */
const MANUAL_COVER_MAX = { width: 230, height: 325 }
/** Les images plus lourdes sont refusées avant d'être lues. */
const MANUAL_COVER_MAX_BYTES = 15 * 1024 * 1024

export interface ManualWorkInput {
  title: string
  year?: number | null
  coverUrl?: string
}

/** Taille à laquelle dessiner une image pour qu'elle tienne dans `max`, sans la déformer ni l'agrandir. */
export function fitWithin(width: number, height: number, max = MANUAL_COVER_MAX): { width: number, height: number } {
  if (!(width > 0) || !(height > 0)) return { width: 0, height: 0 }
  const scale = Math.min(1, max.width / width, max.height / height)
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

/** L'œuvre telle qu'une liste la contient, ou null quand le titre est vide. */
export function manualWork(input: ManualWorkInput, category: Category): MediaSummary | null {
  const title = input.title.replace(/\s+/g, ' ').trim().slice(0, 500)
  if (!title) return null
  const year = input.year && Number.isInteger(input.year) && input.year >= 1800 && input.year <= 2200 ? input.year : undefined
  return {
    ref: { provider: 'custom', id: newId() },
    crossRefs: [],
    category,
    title: { fallback: title },
    coverUrl: input.coverUrl && isDataCover(input.coverUrl) ? input.coverUrl : '',
    year,
    isAdult: false,
  }
}

/** Réduit une image en data URL JPEG (navigateur seulement). */
export async function readCoverFile(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('This file is not an image.')
  if (file.size > MANUAL_COVER_MAX_BYTES) throw new Error('This image is too large (15 MB at most).')
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file)
  }
  catch {
    throw new Error('This image cannot be read.')
  }
  const size = fitWithin(bitmap.width, bitmap.height)
  const canvas = document.createElement('canvas')
  canvas.width = size.width
  canvas.height = size.height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('This image cannot be read.')
  context.fillStyle = '#ffffff'
  context.fillRect(0, 0, size.width, size.height)
  context.drawImage(bitmap, 0, 0, size.width, size.height)
  bitmap.close()
  return canvas.toDataURL('image/jpeg', 0.85)
}
