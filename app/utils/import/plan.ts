/**
 * Pure planning of an import (decision Q4): which works of an AniList or MyAnimeList list go
 * into the open tierlist, and where. Everything goes to Unranked unless the user asks to place
 * works by their score.
 */
import type { Category, MediaSummary, TierList } from '#shared/types/tierlist'
import { createWorkIndex, workKeys } from '../search/merge'
import { CATEGORY_LABELS } from '../tierPresets'

export type ImportStatus = 'completed' | 'current' | 'paused' | 'dropped' | 'planning'

export const IMPORT_STATUSES: ImportStatus[] = ['completed', 'current', 'paused', 'dropped', 'planning']

export interface ImportEntry {
  media: MediaSummary
  /** 1-100, null when the user gave no score. */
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
  /** Inclusive, 1-100 */
  min: number
  max: number
  count: number
}

export interface ImportPlan {
  /** In the order they are added: best scores first. */
  additions: { media: MediaSummary, tierId: string | null }[]
  bands: ScoreBand[]
  counts: {
    total: number
    byStatus: Record<ImportStatus, number>
    otherCategory: number
    /** The works of other categories, per category: they can be imported from a list of that category. */
    otherCategories: Partial<Record<Category, number>>
    filteredOut: number
    alreadyInList: number
    unscored: number
  }
}

const STATUS_ALIASES: Record<string, ImportStatus> = {
  // AniList
  CURRENT: 'current', REPEATING: 'current', COMPLETED: 'completed', PAUSED: 'paused', DROPPED: 'dropped', PLANNING: 'planning',
  // MyAnimeList (text, and the numbers of old exports)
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
 * Split the user's score range evenly between the tiers, best tier first, so someone who
 * never scores below 6/10 still fills the bottom tiers.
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

/** "Manhwa / Manhua / Webtoon (21), Light novel / Web novel (1)": most common first. */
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
