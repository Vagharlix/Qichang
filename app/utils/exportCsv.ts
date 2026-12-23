/**
 * Export pour tableur : une ligne par œuvre, les tiers de haut en bas, puis Unranked. Il ne se
 * réimporte pas (le fichier .json est fait pour ça) ; il sert aux tableurs et aux autres outils.
 */
import type { TierList } from '#shared/types/tierlist'
import { SOURCES, sourceUrl } from '#shared/utils/sources'
import { containerOrder, displayTitle } from './tierlistOps'

const HEADER = ['Tier', 'Rank', 'Title', 'English title', 'Romaji title', 'Native title', 'Format', 'Year', 'Source', 'Source ID', 'Link', 'AniList ID', 'MyAnimeList ID', 'Note']

/** Guillemets de la RFC 4180, et pas de formule injectée quand le fichier est ouvert dans un tableur. */
export function csvCell(value: string | number | undefined | null): string {
  let text = value === undefined || value === null ? '' : String(value)
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

export function listToCsv(list: TierList): string {
  const rows: (string | number | undefined)[][] = [HEADER]
  for (const container of containerOrder(list)) {
    const tier = container === null ? null : list.tiers.find(t => t.id === container)
    const ids = tier ? tier.itemIds : list.unrankedItemIds
    ids.forEach((id, index) => {
      const item = list.items[id]
      if (!item) return
      const { media } = item
      const refs = [media.ref, ...media.crossRefs]
      rows.push([
        tier ? tier.label : 'Unranked',
        tier ? index + 1 : '',
        displayTitle(media, list.settings.titleLanguage),
        media.title.english,
        media.title.romaji,
        media.title.native,
        media.format,
        media.year,
        SOURCES[media.ref.provider].name,
        media.ref.id,
        sourceUrl(media.ref, media.category) ?? '',
        refs.find(ref => ref.provider === 'anilist')?.id,
        refs.find(ref => ref.provider === 'mal')?.id,
        item.note,
      ])
    })
  }
  // CRLF et marque d'ordre des octets : ce que les tableurs attendent pour reconnaître l'UTF-8.
  return `\uFEFF${rows.map(row => row.map(csvCell).join(',')).join('\r\n')}\r\n`
}
