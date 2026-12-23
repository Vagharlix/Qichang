import { describe, expect, it } from 'vitest'
import { normalizeTitle, plainText, stripFormatSuffix } from '#shared/utils/text'

describe('plainText', () => {
  it('turns AniList HTML into paragraphs', () => {
    expect(plainText('First line<br>\nsecond line<br><br>\n<i>Italic</i> &amp; done &#8212; &quot;ok&quot;'))
      .toBe('First line\nsecond line\n\nItalic & done — "ok"')
  })

  it('keeps the text of Markdown links and emphasis', () => {
    expect(plainText('**Bold** and *soft* from [Yen Press](https://yenpress.com/series/(x)).'))
      .toBe('Bold and soft from Yen Press.')
  })

  it('drops tags that could be markup, never rendering them', () => {
    expect(plainText('<script>alert(1)</script>Safe <b onclick="x">text</b>')).toBe('alert(1)Safe text')
  })

  it('keeps a "<" that opens no tag', () => {
    expect(plainText('Level < 5 <i>only</i>')).toBe('Level < 5 only')
  })

  it('stays fast on long malformed texts', () => {
    const started = performance.now()
    for (const part of ['<', '[', '[a](', '[a]((x)', ' ', '\n', '</p> ']) plainText(part.repeat(50_000))
    stripFormatSuffix(`a${' '.repeat(50_000)}b`)
    expect(performance.now() - started).toBeLessThan(1000)
  })

  it('cuts long texts', () => {
    expect(plainText('a'.repeat(50), 10)).toBe(`${'a'.repeat(9)}…`)
    expect(plainText(null)).toBe('')
  })
})

describe('normalizeTitle', () => {
  it('ignores case, accents, punctuation, spacing and a format suffix', () => {
    expect(normalizeTitle('Re:ZERO -Starting Life in Another World-')).toBe(normalizeTitle('re zero starting life in another world'))
    expect(normalizeTitle('Pokémon')).toBe('pokemon')
    expect(normalizeTitle('Lord of Mysteries (Novel)')).toBe('lordofmysteries')
    expect(normalizeTitle('ＳＰＹ×ＦＡＭＩＬＹ')).toBe('spyfamily')
  })

  it('keeps scripts other than Latin', () => {
    expect(normalizeTitle('薬屋のひとりごと')).toBe('薬屋のひとりごと')
  })
})

describe('stripFormatSuffix', () => {
  it('removes the MangaUpdates "(Novel)" suffix only at the end', () => {
    expect(stripFormatSuffix('Lord of Mysteries (Novel)')).toBe('Lord of Mysteries')
    expect(stripFormatSuffix('The (Novel) Club')).toBe('The (Novel) Club')
  })
})
