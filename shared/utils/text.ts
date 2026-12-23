const ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: '\'', nbsp: ' ', hellip: '…', mdash: '—', ndash: '–',
  rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“',
}

/** Lien (ou image) Markdown, dont l'adresse peut contenir des parenthèses ; le texte est capturé. */
export const MARKDOWN_LINK = /!?\[([^[\]]*)\]\([^()]*(?:\([^()]*\)[^()]*)*\)/g

function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, code: string) => {
    if (code[0] === '#') {
      const value = code[1]?.toLowerCase() === 'x' ? Number.parseInt(code.slice(2), 16) : Number.parseInt(code.slice(1), 10)
      return Number.isFinite(value) && value > 0 && value <= 0x10FFFF ? String.fromCodePoint(value) : match
    }
    return ENTITIES[code.toLowerCase()] ?? match
  })
}

/**
 * Transforme la description d'une source (HTML d'AniList et de MangaUpdates, Markdown de RanobeDB,
 * un peu de BBCode) en texte simple. Le résultat est affiché comme du texte, jamais comme du HTML.
 */
export function plainText(input: string | null | undefined, maxLength = 5000): string {
  if (!input) return ''
  let text = input
    .replace(/\r\n?/g, '\n')
    .replace(/<br\s*\/?>\n?/gi, '\n')
    .replace(/<\/p>\s*<p[^>]*>/gi, '\n\n')
    .replace(/<[^<>]*>/g, '')
    .replace(/\[(\/?)(b|i|u|s|url|spoiler|quote|center)(=[^\]]*)?\]/gi, '')
    // Liens et mises en forme Markdown : garder le texte.
    .replace(MARKDOWN_LINK, '$1')
    .replace(/(\*\*|__|~~)(.+?)\1/g, '$2')
    .replace(/(^|\W)[*_](\S(?:.*?\S)?)[*_](?=\W|$)/g, '$1$2')
  text = decodeEntities(text)
    .replace(/[ \t]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
  if (text.length > maxLength) text = `${text.slice(0, maxLength - 1).trimEnd()}…`
  return text
}

/** « 1 volume », « 3 volumes ». */
export function plural(count: number, unit: string): string {
  return `${count} ${unit}${count === 1 ? '' : 's'}`
}

/** Les faits courts d'une fiche : « Finished », « 12 episodes », « 1 volume ». */
export function workFacts(status: string | undefined, counts: { episodes?: number | null, volumes?: number | null, chapters?: number | null }): string[] {
  const facts = status ? [status] : []
  if (counts.episodes) facts.push(plural(counts.episodes, 'episode'))
  if (counts.volumes) facts.push(plural(counts.volumes, 'volume'))
  if (counts.chapters) facts.push(plural(counts.chapters, 'chapter'))
  return facts
}

/**
 * Forme comparable d'un titre : Unicode normalisé, en minuscules, sans accents, ponctuation,
 * espaces ni « (Novel) » final, pour que « Re:ZERO » et « re zero » soient égaux.
 */
export function normalizeTitle(title: string): string {
  return title
    .normalize('NFKC')
    .toLowerCase()
    .replace(/\((?:light |web )?novel\)|\((?:manga|manhwa|manhua|webtoon|comic)\)/g, '')
    // Accents retirés des lettres latines seulement : les marques japonaises (ご, が) font partie du
    // mot.
    .normalize('NFKD')
    .replace(/(\p{Script=Latin})\p{M}+/gu, '$1')
    .normalize('NFC')
    .replace(/[^\p{L}\p{N}]/gu, '')
}

/** « Lord of Mysteries (Novel) » → « Lord of Mysteries » (MangaUpdates ajoute un suffixe aux adaptations). */
export function stripFormatSuffix(title: string): string {
  return title.trimEnd().replace(/\((?:Light |Web )?Novel\)$/i, '').trim() || title
}
