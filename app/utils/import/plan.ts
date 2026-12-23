/**
 * Plan d'un import (décision 0006), en fonctions pures : quelles œuvres d'une liste AniList ou
 * MyAnimeList entrent dans la tierlist ouverte, et où. Tout va dans Unranked, sauf si l'utilisateur
 * demande un placement par note.
 */
import type { Category, MediaSummary, TierList } from '#shared/types/tierlist'
import { createWorkIndex, workKeys } from '../search/merge'
import { CATEGORY_LABELS } from '../tierPresets'

export type ImportStatus = 'completed' | 'current' | 'paused' | 'dropped' | 'planning'

export const IMPORT_STATUSES: ImportStatus[] = ['completed', 'current', 'paused', 'dropped', 'planning']

export interface ImportEntry {
  media: MediaSummary
  /** 1 à 100, null quand l'utilisateur n'a pas mis de note. */
  score: number | null
  status: ImportStatus
}

export type Placement = 'unranked' | 'score'

export interface ImportOptions {
  statuses: ImportStatus[]
  placement: Placement
}

export interface ScoreBand {
  tierId: string
  label: string
  /** Bornes comprises, 1 à 100 */
  min: number
  max: number
  count: number
}

export interface ImportPlan {
  /** Dans l'ordre d'ajout : meilleures notes d'abord. */
  additions: { media: MediaSummary, tierId: string | null }[]
  bands: ScoreBand[]
  counts: {
    total: number
    byStatus: Record<ImportStatus, number>
    otherCategory: number
    /**
     * Les œuvres des autres catégories, par catégorie : elles s'importent depuis une liste de cette
     * catégorie.
     */
    otherCategories: Partial<Record<Category, number>>
    filteredOut: number
    alreadyInList: number
    unscored: number
  }
}

const STATUS_ALIASES: Record<string, ImportStatus> = {
  // AniList
  CURRENT: 'current', REPEATING: 'current', COMPLETED: 'completed', PAUSED: 'paused', DROPPED: 'dropped', PLANNING: 'planning',
  // MyAnimeList (texte, et nombres des anciens exports)
  'watching': 'current', 'reading': 'current', 'completed': 'completed', 'on-hold': 'paused', 'dropped': 'dropped',
  'plan to watch': 'planning', 'plan to read': 'planning',
  '1': 'current', '2': 'completed', '3': 'paused', '4': 'dropped', '6': 'planning',
}

export function normalizeStatus(raw: string): ImportStatus | null {
  const value = raw.trim()
  if ((IMPORT_STATUSES as string[]).includes(value)) return value as ImportStatus
  return STATUS_ALIASES[value] ?? STATUS_ALIASES[value.toLowerCase()] ?? null
}

/**
 * Répartit la plage de notes de l'utilisateur en parts égales entre les tiers, le meilleur d'abord :
 * même quelqu'un qui ne note jamais sous 6/10 remplit les derniers tiers.
 */
export function scoreBands(tiers: TierList['tiers'], scores: number[]): Omit<ScoreBand, 'count'>[] {
  if (!tiers.length || !scores.length) return []
  const low = Math.min(...scores)
  const high = Math.max(...scores)
  const span = high - low + 1
  const count = Math.min(tiers.length, span)
  return tiers.slice(0, count).map((tier, index) => ({
    tierId: tier.id,
    label: tier.label,
    max: high - Math.floor((span * index) / count),
    min: high - Math.floor((span * (index + 1)) / count) + 1,
  }))
}

/** « Manhwa / Manhua / Webtoon (21), Light novel / Web novel (1) » : la plus fréquente d'abord. */
export function otherCategoriesText(counts: Partial<Record<Category, number>>): string {
  return (Object.entries(counts) as [Category, number][])
    .filter(([, count]) => count > 0)
    .sort(([, a], [, b]) => b - a)
    .map(([category, count]) => `${CATEGORY_LABELS[category]} (${count})`)
    .join(', ')
}

function bandFor(bands: Omit<ScoreBand, 'count'>[], score: number) {
  return bands.find(band => score >= band.min && score <= band.max)
}

export function planImport(list: TierList, entries: ImportEntry[], options: ImportOptions): ImportPlan {
  const byStatus = Object.fromEntries(IMPORT_STATUSES.map(status => [status, 0])) as Record<ImportStatus, number>
  const existing = createWorkIndex(Object.values(list.items), item => item.media)
  const seen = new Set<string>()
  const counts: ImportPlan['counts'] = { total: entries.length, byStatus, otherCategory: 0, otherCategories: {}, filteredOut: 0, alreadyInList: 0, unscored: 0 }
  const kept: ImportEntry[] = []

  for (const entry of entries) {
    if (entry.media.category !== list.category) {
      counts.otherCategory++
      counts.otherCategories[entry.media.category] = (counts.otherCategories[entry.media.category] ?? 0) + 1
      continue
    }
    byStatus[entry.status]++
    if (!options.statuses.includes(entry.status)) {
      counts.filteredOut++
      continue
    }
    const keys = workKeys(entry.media)
    if (keys.some(key => seen.has(key)) || existing.find(entry.media)) {
      counts.alreadyInList++
      continue
    }
    keys.forEach(key => seen.add(key))
    if (!entry.score) counts.unscored++
    kept.push(entry)
  }

  kept.sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
  const bandsWithoutCount = scoreBands(list.tiers, kept.map(entry => entry.score).filter((score): score is number => !!score))
  const bands: ScoreBand[] = bandsWithoutCount.map(band => ({ ...band, count: 0 }))
  const additions = kept.map((entry) => {
    if (options.placement !== 'score' || !entry.score) return { media: entry.media, tierId: null }
    const band = bandFor(bands, entry.score) as ScoreBand | undefined
    if (band) band.count++
    return { media: entry.media, tierId: band?.tierId ?? null }
  })
  return { additions, bands, counts }
}
