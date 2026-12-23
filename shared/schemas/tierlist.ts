/**
 * Runtime validation of a TierList, for everything that did not come from our own code:
 * IndexedDB (written by an older or newer version of the app) and imported JSON files.
 */
import { z } from 'zod'
import type { TierList } from '../types/tierlist'
import { isDataCover, isProxyAllowed } from '../utils/images'

// No `new Function`: the Content-Security-Policy forbids it, and Zod would try it once (and log a
// violation) before falling back to this mode anyway.
z.config({ jitless: true })

const CATEGORIES = ['anime', 'manga', 'manhwa', 'novel'] as const
const PROVIDERS = ['anilist', 'mal', 'mangaupdates', 'ranobedb', 'kitsu', 'custom'] as const

/** Generous limits: they only exist to refuse absurd files before they reach the UI. */
const LIMITS = {
  title: 200,
  tierLabel: 40,
  tiers: 50,
  items: 5000,
  text: 500,
  note: 2000,
}

const text = (max = LIMITS.text) => z.string().max(max)
const hexColor = z.string().regex(/^#[0-9a-f]{6}$/i).transform(value => value.toLowerCase())
/**
 * Covers come from the known image hosts (HTTPS), or are small images added by hand (data URLs).
 * Anything else is dropped (the card shows its title): a cover from another site would tell that
 * site the IP address of whoever opens a shared file, and the Content-Security-Policy blocks it.
 */
const coverUrl = z.string().transform((value) => {
  if (isDataCover(value)) return value
  return value.length <= 2000 && isProxyAllowed(value) ? value : ''
})

const externalRef = z.object({
  provider: z.enum(PROVIDERS),
  id: text(100).min(1),
})

const mediaSummary = z.object({
  ref: externalRef,
  crossRefs: z.array(externalRef).max(20).default([]),
  category: z.enum(CATEGORIES),
  title: z.object({
    romaji: text().optional(),
    english: text().optional(),
    native: text().optional(),
    fallback: text().min(1),
  }),
  coverUrl,
  coverColor: hexColor.optional().catch(undefined),
  format: text(50).optional(),
  countryOfOrigin: text(10).optional(),
  year: z.number().int().min(1800).max(2200).optional().catch(undefined),
  isAdult: z.boolean().default(false),
})

const tierItem = z.object({
  id: text(100).min(1),
  media: mediaSummary,
  note: text(LIMITS.note).optional(),
})

const tier = z.object({
  id: text(100).min(1),
  label: z.string().transform(value => value.slice(0, LIMITS.tierLabel)),
  color: hexColor,
  itemIds: z.array(z.string()).max(LIMITS.items),
})

const isoDate = z.string().refine(value => !Number.isNaN(Date.parse(value)), 'Invalid date')

const tierListSchema = z.object({
  schemaVersion: z.literal(1),
  id: text(100).min(1),
  title: z.string().transform(value => value.slice(0, LIMITS.title)),
  category: z.enum(CATEGORIES),
  tiers: z.array(tier).max(LIMITS.tiers),
  unrankedItemIds: z.array(z.string()).max(LIMITS.items),
  items: z.record(z.string(), tierItem).refine(items => Object.keys(items).length <= LIMITS.items, 'Too many items'),
  settings: z.object({
    titleLanguage: z.enum(['romaji', 'english', 'native']).catch('english'),
    showTitles: z.boolean().catch(false),
    itemSize: z.enum(['small', 'medium', 'large']).catch('medium'),
  }).default({ titleLanguage: 'english', showTitles: false, itemSize: 'medium' }),
  createdAt: isoDate,
  updatedAt: isoDate,
})

export type ParseResult =
  | { ok: true, list: TierList, repaired: string[] }
  | { ok: false, error: string }

/**
 * Validate a list and repair what can be repaired: ids pointing to no item are dropped, an
 * item placed twice keeps its first place, items placed nowhere go to the end of Unranked,
 * and items of another category are removed (one category per list).
 */
export function parseTierList(data: unknown): ParseResult {
  const result = tierListSchema.safeParse(data)
  if (!result.success) {
    const issue = result.error.issues[0]
    const path = issue?.path.join('.') || 'list'
    return { ok: false, error: `${path}: ${issue?.message ?? 'invalid'}` }
  }

  const list = result.data as TierList
  const repaired: string[] = []

  for (const [key, item] of Object.entries(list.items)) {
    if (item.id !== key || item.media.category !== list.category) {
      repaired.push(item.id !== key ? `item ${key} had a mismatched id` : `item ${key} belongs to another category`)
      // eslint-disable-next-line @typescript-eslint/no-dynamic-delete
      delete list.items[key]
    }
  }

  const placed = new Set<string>()
  const keep = (ids: string[]) => ids.filter((id) => {
    if (!(id in list.items) || placed.has(id)) {
      repaired.push(`dropped a duplicate or unknown placement of ${id}`)
      return false
    }
    placed.add(id)
    return true
  })
  for (const t of list.tiers) t.itemIds = keep(t.itemIds)
  list.unrankedItemIds = keep(list.unrankedItemIds)

  const orphans = Object.keys(list.items).filter(id => !placed.has(id))
  if (orphans.length) {
    repaired.push(`${orphans.length} item(s) placed nowhere moved to Unranked`)
    list.unrankedItemIds.push(...orphans)
  }

  const tierIds = new Set<string>()
  for (const t of list.tiers) {
    if (tierIds.has(t.id)) return { ok: false, error: `tiers: duplicate id ${t.id}` }
    tierIds.add(t.id)
  }

  return { ok: true, list, repaired }
}
