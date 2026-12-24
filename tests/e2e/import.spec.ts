import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'
import { action, itemIds, newList, routeCovers, tier, toasts, unranked, waitForSave } from './helpers'

function anime(id: number, title: string, extra: Record<string, unknown> = {}) {
  return {
    id, idMal: id + 1000, type: 'ANIME', format: 'TV', status: 'FINISHED', countryOfOrigin: 'JP', isAdult: false,
    startDate: { year: 2010 }, title: { romaji: title, english: title, native: null }, synonyms: [],
    coverImage: { large: `https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/${id}.jpg`, color: null },
    ...extra,
  }
}

/** AniList vu par l'import : la liste d'un utilisateur, et des œuvres cherchées par identifiant MyAnimeList. */
async function routeAniList(page: Page) {
  await page.route('https://graphql.anilist.co/**', async (route) => {
    const { query, variables } = route.request().postDataJSON() as { query: string, variables: Record<string, unknown> }
    const headers = { 'Access-Control-Allow-Origin': '*' }
    if (query.includes('MediaListCollection')) {
      if (variables.userName !== 'tester') {
        await route.fulfill({ status: 404, headers, json: { errors: [{ message: 'User not found', status: 404 }], data: { MediaListCollection: null } } })
        return
      }
      const entries = [
        { status: 'COMPLETED', score: 95, media: anime(1, 'Best Show') },
        { status: 'COMPLETED', score: 40, media: anime(2, 'Weak Show') },
        { status: 'CURRENT', score: 0, media: anime(3, 'Ongoing Show') },
        { status: 'PLANNING', score: 0, media: anime(4, 'Someday Show') },
        { status: 'COMPLETED', score: 70, media: anime(5, 'Music Video', { format: 'MUSIC' }) },
      ]
      await route.fulfill({ headers, json: { data: { MediaListCollection: { hasNextChunk: false, lists: [{ entries }, { entries: entries.slice(0, 1) }] } } } })
      return
    }
    if (query.includes('idMal_in')) {
      const ids = variables.ids as number[]
      const media = ids.filter(id => id !== 998 && id !== 999).map(id => anime(id - 1000, `MAL work ${id}`))
      await route.fulfill({ headers, json: { data: { Page: { media } } } })
      return
    }
    await route.fulfill({ headers, json: { data: {} } })
  })
}

/** Lit la liste AniList d'un utilisateur dans la fenêtre d'import. */
async function readAniList(page: Page, userName: string) {
  await page.locator('#anilist-user').fill(userName)
  await page.locator('[form="import-form"]').click()
}

/** Une ligne de la revue qui nomme ou compte ce que l'import laisse de côté. */
const leftOut = (page: Page, reason: string) => page.locator(`#import-review [data-left-out="${reason}"]`)

test.beforeEach(async ({ page }) => {
  await routeCovers(page)
  await routeAniList(page)
})

test('imports a public AniList list into Unranked, then by score', async ({ page }) => {
  await newList(page, 'anime')
  await page.locator('#open-import').click()
  await readAniList(page, 'nobody')
  await expect(page.locator('#import-error')).toContainText('nobody')

  await readAniList(page, 'tester')
  await expect(page.locator('#import-found')).toHaveText('5')
  // Nommée plutôt que retirée en silence, avec un lien vers l'œuvre.
  await expect(leftOut(page, 'music').getByRole('link', { name: 'Music Video' })).toHaveAttribute('href', 'https://anilist.co/anime/5')
  // « Planning » est décoché par défaut.
  const planning = page.locator('#import-review [role="checkbox"][data-status="planning"]')
  await expect(planning).not.toBeChecked()
  await expect(page.locator('#import-confirm')).toContainText('3')
  await page.locator('#import-confirm').click()

  await expect(toasts(page)).toHaveText(/^3 /)
  await expect(page.locator('#unranked-heading')).toContainText('(3)')

  // Une seconde fois, en plaçant par note : les œuvres déjà là sont ignorées.
  await page.locator('#open-import').click()
  await readAniList(page, 'tester')
  await expect(leftOut(page, 'in-list')).toContainText('3')
  await planning.check()
  await page.locator('#import-review [role="radio"][value="score"]').click()
  await expect(page.locator('#import-unscored')).toContainText('1')
  await expect(page.locator('#import-confirm')).toContainText('1')
  await page.locator('#import-confirm').click()
  await expect(page.locator('#unranked-heading')).toContainText('(4)')
  await waitForSave(page)

  // Chaque import s'annule et se rétablit d'un coup.
  await page.keyboard.press('Control+z')
  await expect(page.locator('#unranked-heading')).toContainText('(3)')
  await page.keyboard.press('Control+z')
  await expect(page.locator('#unranked-heading')).toContainText('(0)')
  await page.keyboard.press('Control+y')
  await expect(page.locator('#unranked-heading')).toContainText('(3)')
  await expect(page.locator('#announcement')).toContainText('3 works')
})

test('imports a MyAnimeList export by score through AniList', async ({ page }) => {
  await newList(page, 'anime')
  await page.locator('#open-import').click()
  await page.locator('#import-form [role="radio"][value="mal"]').click()
  const xml = `<?xml version="1.0" encoding="UTF-8" ?><myanimelist><myinfo><user_export_type>1</user_export_type></myinfo>
    <anime><series_animedb_id>1010</series_animedb_id><series_title><![CDATA[Ten]]></series_title><my_score>10</my_score><my_status>Completed</my_status></anime>
    <anime><series_animedb_id>1011</series_animedb_id><series_title><![CDATA[Five]]></series_title><my_score>5</my_score><my_status>Dropped</my_status></anime>
    <anime><series_animedb_id>998</series_animedb_id><series_title><![CDATA[Only on Kitsu]]></series_title><my_score>0</my_score><my_status>Completed</my_status></anime>
    <anime><series_animedb_id>999</series_animedb_id><series_title><![CDATA[Unknown anywhere]]></series_title><my_score>8</my_score><my_status>Completed</my_status></anime>
  </myanimelist>`
  // Kitsu relie les identifiants MAL à ses propres œuvres : il connaît 998.
  await page.route('https://kitsu.app/api/edge/mappings?**', route => route.fulfill({
    headers: { 'Access-Control-Allow-Origin': '*' },
    json: {
      data: [{ id: '1', type: 'mappings', attributes: { externalSite: 'myanimelist/anime', externalId: '998' }, relationships: { item: { data: { id: '42', type: 'anime' } } } }],
      included: [{ id: '42', type: 'anime', attributes: { canonicalTitle: 'Only on Kitsu', subtype: 'special', startDate: '2014-10-04', posterImage: { small: 'https://media.kitsu.app/anime/42/small.jpg' } } }],
    },
  }))
  await page.locator('#mal-file').setInputFiles({ name: 'animelist.xml', mimeType: 'text/xml', buffer: Buffer.from(xml) })
  await page.locator('[form="import-form"]').click()

  await expect(page.locator('#import-found')).toHaveText('3')
  await expect(leftOut(page, 'missing').getByRole('link', { name: 'Unknown anywhere' })).toHaveAttribute('href', 'https://myanimelist.net/anime/999')
  const review = page.locator('#import-review')
  await review.locator('[role="radio"][value="score"]').click()
  // Tier, scores, nombre d'œuvres.
  await expect(review.getByRole('row').nth(1).getByRole('cell')).toHaveText(['S', '10', '1'])
  await expect(review.getByRole('row').nth(2).getByRole('cell')).toHaveText(['A', '9', '0'])
  await expect(page.locator('#import-unscored')).toContainText('1')
  await page.locator('#import-confirm').click()

  // 10 → S et 5 → F : la plage de notes 5 à 10 est répartie entre les six tiers.
  await expect.poll(async () => (await itemIds(tier(page, 0))).length).toBe(1)
  await expect.poll(async () => (await itemIds(tier(page, 5))).length).toBe(1)
  // L'œuvre trouvée sur Kitsu n'a pas de note : elle attend dans Unranked.
  await expect(unranked(page).getByRole('button', { name: 'Only on Kitsu' })).toBeVisible()
})

test('exports the list as a spreadsheet', async ({ page }) => {
  await newList(page, 'anime')
  await page.locator('#open-import').click()
  await readAniList(page, 'tester')
  await page.locator('#import-confirm').click()

  await action(page, 'share').click()
  const downloadPromise = page.waitForEvent('download')
  await page.locator('[data-share="csv"]').click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toBe('my-anime-tierlist.csv')
  const csv = await readFile(await download.path(), 'utf8')
  expect(csv.split('\r\n')[1]).toMatch(/^Unranked,,Best Show,/)
})
