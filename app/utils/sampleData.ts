import type { MediaSummary } from '#shared/types/tierlist'

const ANILIST_COVER = 'https://s4.anilist.co/file/anilistcdn/media/manga/cover/large/'

function anilistNovel(
  id: number, idMal: number, cover: string, year: number,
  title: MediaSummary['title'], coverColor?: string,
): MediaSummary {
  return {
    ref: { provider: 'anilist', id: String(id) },
    crossRefs: [{ provider: 'mal', id: String(idMal) }],
    category: 'novel',
    title,
    coverUrl: ANILIST_COVER + cover,
    coverColor,
    format: 'Light novel',
    countryOfOrigin: 'JP',
    year,
    isAdult: false,
  }
}

/**
 * Light novels et web novels du bouton « Try the sample ». Identifiants et couvertures vérifiés sur
 * AniList, RanobeDB et MangaUpdates le 2026-12-03 ; les trois hôtes d'images sont mélangés exprès,
 * pour que l'export PNG passe par les images directes (CORS) et par notre route `/api/img`.
 */
export const SAMPLE_NOVELS: readonly MediaSummary[] = [
  anilistNovel(94970, 89357, 'bx94970-q77X5sfRIKvU.jpg', 2015, {
    romaji: 'Youkoso Jitsuryoku Shijou Shugi no Kyoushitsu e', english: 'Classroom of the Elite',
    native: 'ようこそ実力至上主義の教室へ', fallback: 'Classroom of the Elite',
  }, '#e450a1'),
  anilistNovel(85470, 70261, 'nx85470-jt6BF9tDWB2X.jpg', 2014, {
    romaji: 'Mushoku Tensei: Isekai Ittara Honki Dasu', english: 'Mushoku Tensei: Jobless Reincarnation',
    native: '無職転生 ～異世界行ったら本気だす～', fallback: 'Mushoku Tensei',
  }, '#f1bb1a'),
  anilistNovel(85737, 74697, 'bx85737-WkWOr5EgwPyo.jpg', 2014, {
    romaji: 'Re:Zero kara Hajimeru Isekai Seikatsu', english: 'Re:ZERO -Starting Life in Another World-',
    native: 'Re:ゼロから始める異世界生活', fallback: 'Re:ZERO',
  }),
  anilistNovel(98610, 104039, 'bx98610-TIf7R1gkU0vc.jpg', 2017, {
    romaji: '86: Eighty Six', english: '86—EIGHTY-SIX', native: '86―エイティシックス―', fallback: '86',
  }, '#e46b28'),
  anilistNovel(39115, 9115, 'bx39115-2uLgBuM30i1b.jpg', 2006, {
    romaji: 'Ookami to Koushinryou', english: 'Spice & Wolf', native: '狼と香辛料', fallback: 'Spice & Wolf',
  }),
  anilistNovel(85976, 81669, 'bx85976-hVr99G1kD1M5.png', 2012, {
    romaji: 'Overlord', english: 'Overlord', native: 'オーバーロード', fallback: 'Overlord',
  }, '#f1bb35'),
  anilistNovel(86355, 87610, 'bx86355-pGwmLqVTwwE4.jpg', 2014, {
    romaji: 'Tensei Shitara Slime Datta Ken', english: 'That Time I Got Reincarnated as a Slime',
    native: '転生したらスライムだった件', fallback: 'Tensura',
  }, '#c9e4f1'),
  anilistNovel(86238, 60553, 'nx86238-PvTZXUWWg2gd.jpg', 2013, {
    romaji: 'Kono Subarashii Sekai ni Shukufuku wo!', english: 'KonoSuba: God\'s Blessing on This Wonderful World!',
    native: 'この素晴らしい世界に祝福を！', fallback: 'KonoSuba',
  }, '#e4860d'),
  {
    ref: { provider: 'ranobedb', id: '3768' },
    crossRefs: [],
    category: 'novel',
    title: { romaji: 'Kusuriya no Hitorigoto', english: 'The Apothecary Diaries', native: '薬屋のひとりごと', fallback: 'The Apothecary Diaries' },
    coverUrl: 'https://images.ranobedb.org/XXBabd2etPCV3U1L.jpg',
    format: 'Light novel',
    countryOfOrigin: 'JP',
    isAdult: false,
  },
  {
    ref: { provider: 'ranobedb', id: '4239' },
    crossRefs: [],
    category: 'novel',
    title: { romaji: 'Honzuki no Gekokujou', english: 'Ascendance of a Bookworm', native: '本好きの下剋上', fallback: 'Ascendance of a Bookworm' },
    coverUrl: 'https://images.ranobedb.org/JRyl0lKuDyU9APLX.jpg',
    format: 'Light novel',
    countryOfOrigin: 'JP',
    isAdult: false,
  },
  {
    ref: { provider: 'mangaupdates', id: '27671893054' },
    crossRefs: [],
    category: 'novel',
    title: { romaji: 'Guimi Zhi Zhu', english: 'Lord of Mysteries', native: '诡秘之主', fallback: 'Lord of Mysteries' },
    coverUrl: 'https://cdn.mangaupdates.com/image/i409427.png',
    format: 'Web novel',
    countryOfOrigin: 'CN',
    year: 2018,
    isAdult: false,
  },
  {
    ref: { provider: 'mangaupdates', id: '25659407449' },
    crossRefs: [],
    category: 'novel',
    title: { romaji: 'Jeonjijeok Dokja Sijeom', english: 'Omniscient Reader\'s Viewpoint', native: '전지적 독자 시점', fallback: 'Omniscient Reader\'s Viewpoint' },
    coverUrl: 'https://cdn.mangaupdates.com/image/i316993.jpg',
    format: 'Web novel',
    countryOfOrigin: 'KR',
    year: 2021,
    isAdult: false,
  },
]
