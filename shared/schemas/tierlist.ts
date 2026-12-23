/**
 * Validation d'une TierList, pour tout ce qui ne vient pas de notre propre code : IndexedDB (écrit
 * par une version plus ancienne ou plus récente du site) et fichiers JSON importés.
 */
import { z } from 'zod'
import type { ProviderId, TierList } from '../types/tierlist'
import { isDataCover, isProxyAllowed } from '../utils/images'
import { SOURCES } from '../utils/sources'

// Pas de `new Function` : la Content-Security-Policy l'interdit, et Zod l'essaierait une fois (en
// laissant une erreur dans la console) avant de se rabattre sur ce mode.
z.config({ jitless: true })

const CATEGORIES = ['anime', 'manga', 'manhwa', 'novel'] as const

/** Limites larges : elles servent seulement à refuser un fichier absurde avant qu'il atteigne l'interface. */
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
 * Les couvertures viennent des hôtes d'images connus (HTTPS) ou sont de petites images ajoutées à
 * la main (data URL). Le reste est retiré (la carte montre le titre) : une couverture d'un autre
 * site lui donnerait l'adresse IP de quiconque ouvre un fichier partagé, et la
 * Content-Security-Policy la bloque.
 */
const coverUrl = z.string().transform((value) => {
  if (isDataCover(value)) return value
  return value.length <= 2000 && isProxyAllowed(value) ? value : ''
})

const externalRef = z.object({
  provider: z.enum(Object.keys(SOURCES) as ProviderId[]),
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
 * Valide une liste et répare ce qui peut l'être : les identifiants sans œuvre sont retirés, une
 * œuvre placée deux fois garde sa première place, celles qui ne sont nulle part vont à la fin
 * d'Unranked, et celles d'une autre catégorie sont retirées (une catégorie par liste).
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
