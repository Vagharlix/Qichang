import { expect, test, type Page } from '@playwright/test'
import { COVER_RGB, dragWithMouse, itemIds, routeCovers, solidPng, tier, unranked, waitForSave } from './helpers'

/** AniList media as the GraphQL API returns them. */
function aniListMedia(id: number, title: string, extra: Record<string, unknown> = {}) {
  return {
    id, idMal: id + 1000, type: 'MANGA', format: 'NOVEL', status: 'RELEASING', countryOfOrigin: 'JP', isAdult: false,
    startDate: { year: 2014 }, title: { romaji: null, english: title, native: null }, synonyms: [],
    coverImage: { large: `https://s4.anilist.co/file/anilistcdn/media/manga/cover/medium/${id}.jpg`, color: '#aa3355' },
    description: `Summary of ${title} from AniList.`, genres: ['Mystery'],
    episodes: null, chapters: null, volumes: null, ...extra,
  }
}

function serverResult(provider: 'ranobedb' | 'mangaupdates', id: string, title: string, year = 2014) {
  return {
    ref: { provider, id }, crossRefs: [], category: 'novel', title: { fallback: title }, coverUrl: '', format: 'Light novel',
    year, isAdult: false, altTitles: [],
  }
}

interface Sources {
  anilist?: object[] | 'busy'
  ranobedb?: object[]
  mangaupdates?: object[]
}

/** Answer the three sources from memory; AniList answers every page alias of the query. */
async function routeSources(page: Page, sources: Sources) {
  await page.route('https://graphql.anilist.co/**', async (route) => {
    if (sources.anilist === 'busy') {
      // Like AniList: scripts cannot read Retry-After, only the X-RateLimit-* headers.
      await route.fulfill({
        status: 429,
        headers: {
          'Retry-After': '42',
          'X-RateLimit-Reset': String(Math.floor(Date.now() / 1000) + 42),
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Expose-Headers': 'X-RateLimit-Limit, X-RateLimit-Remaining, X-RateLimit-Reset',
        },
        json: { errors: [{ message: 'Too Many Requests.', status: 429 }] },
      })
      return
    }
    const { query } = route.request().postDataJSON() as { query: string }
    const aliases = [...query.matchAll(/(\w+): Page/g)].map(match => match[1]!)
    const data = Object.fromEntries(aliases.map((alias, index) => [alias, { media: index === 0 ? sources.anilist ?? [] : [] }]))
    await route.fulfill({ json: { data }, headers: { 'Access-Control-Allow-Origin': '*' } })
  })
  await page.route('**/api/ranobedb/search?**', route => route.fulfill({ json: sources.ranobedb ?? [] }))
  await page.route('**/api/mangaupdates/search?**', route => route.fulfill({ json: sources.mangaupdates ?? [] }))
  await page.route('**/api/ranobedb/series/**', route => route.fulfill({
    json: { description: 'Summary from RanobeDB.', genres: [], crossRefs: [{ provider: 'anilist', id: '99026' }], facts: ['3 volumes'] },
  }))
}

async function newNovelList(page: Page) {
  await page.goto('/lists')
  await page.getByRole('button', { name: 'New tierlist' }).first().click()
  await page.getByText('Light novel / Web novel', { exact: true }).click()
  await page.getByRole('button', { name: 'Create' }).click()
  await expect(page).toHaveURL(/\/lists\/[\w-]+$/)
}

const searchBox = (page: Page) => page.getByRole('searchbox', { name: 'Search for a work to add' })
const results = (page: Page) => page.getByTestId('search-results').locator('[data-result]')

test.beforeEach(async ({ page }) => {
  await routeCovers(page)
})

test('merges the sources without duplicates and adds a result from its preview', async ({ page }) => {
  await routeSources(page, {
    anilist: [aniListMedia(99026, 'The Apothecary Diaries'), aniListMedia(5, 'Another Story', { startDate: { year: 2020 } })],
    ranobedb: [serverResult('ranobedb', '3768', 'The Apothecary Diaries'), serverResult('ranobedb', '14147', 'The Apothecary Witch', 2022)],
    mangaupdates: [serverResult('mangaupdates', '42', 'The Apothecary Diaries', 2011)],
  })
  await newNovelList(page)

  await page.keyboard.press('/')
  await expect(searchBox(page)).toBeFocused()
  await page.keyboard.type('apothecary')
  await expect(page.getByRole('status').filter({ hasText: 'results from AniList, RanobeDB and MangaUpdates' })).toContainText('3 results')
  await expect(results(page)).toHaveCount(3)
  await expect(page.locator('[data-result="anilist:99026"]')).toHaveCount(1)

  await page.locator('[data-result="anilist:99026"]').click()
  const preview = page.getByTestId('preview')
  await expect(preview.getByRole('heading')).toHaveText('The Apothecary Diaries')
  await expect(preview.getByTestId('description')).toHaveText('Summary of The Apothecary Diaries from AniList.')
  await expect(preview.getByRole('link', { name: 'RanobeDB' })).toHaveAttribute('href', 'https://ranobedb.org/series/3768')
  await expect(preview.getByRole('link', { name: 'MangaUpdates' })).toBeVisible()

  await preview.getByRole('group', { name: 'Add to' }).getByRole('button', { name: 'A', exact: true }).click()
  await expect.poll(async () => (await itemIds(tier(page, 1))).length).toBe(1)
  await expect(page.locator('[data-result="anilist:99026"]')).toContainText('In list')
  // The preview now shows the item of the list.
  await expect(preview.getByRole('group', { name: 'Move to' })).toBeVisible()
  await waitForSave(page)

  // The work is in the list: a RanobeDB-only copy of it is recognised by its title.
  await page.reload()
  await expect.poll(async () => (await itemIds(tier(page, 1))).length).toBe(1)
  await searchBox(page).fill('apothecary')
  await expect(page.locator('[data-result="anilist:99026"]')).toContainText('In list')
})

test('drags a result into a tier and adds others with the keyboard', async ({ page }) => {
  await routeSources(page, {
    anilist: [aniListMedia(1, 'First Novel'), aniListMedia(2, 'Second Novel'), aniListMedia(3, 'Third Novel')],
  })
  await newNovelList(page)
  await searchBox(page).fill('novel')
  await expect(results(page)).toHaveCount(3)

  await dragWithMouse(page, page.locator('[data-result="anilist:1"]'), tier(page, 0))
  await expect.poll(async () => (await itemIds(tier(page, 0))).length).toBe(1)
  // Copied, not moved: the result stays in the results, marked.
  await expect(page.locator('[data-result="anilist:1"]')).toContainText('In list')
  await expect(page.locator('[aria-live="polite"]').last()).toContainText('First Novel: tier S, position 1')

  await page.locator('[data-result="anilist:2"]').focus()
  await page.keyboard.press('3')
  await expect.poll(async () => (await itemIds(tier(page, 2))).length).toBe(1)
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('[data-result="anilist:3"]')).toBeFocused()
  await page.keyboard.press('0')
  await expect.poll(async () => (await itemIds(unranked(page))).length).toBe(1)

  // Adding the same work again is refused.
  await page.keyboard.press('1')
  await expect(page.locator('[aria-live="polite"]').last()).toContainText('Third Novel is already in Unranked')
  await expect(page.locator('[data-item-id]')).toHaveCount(3)

  // A result already in the list cannot be dragged in a second time.
  await dragWithMouse(page, page.locator('[data-result="anilist:1"]'), tier(page, 1))
  await expect(page.locator('[data-item-id]')).toHaveCount(3)
  expect(await itemIds(tier(page, 1))).toEqual([])
})

test('says which source is busy and still shows the others', async ({ page }) => {
  await routeSources(page, {
    anilist: 'busy',
    ranobedb: [serverResult('ranobedb', '3768', 'The Apothecary Diaries')],
  })
  await newNovelList(page)
  await searchBox(page).fill('apothecary')
  await expect(page.getByRole('alert').filter({ hasText: 'AniList' })).toHaveText(/^AniList is busy, try again in 4[0-2] s\.$/)
  await expect(results(page)).toHaveCount(1)

  // RanobeDB results have no summary in the search: it is fetched for the preview.
  await results(page).first().click()
  await expect(page.getByTestId('description')).toHaveText('Summary from RanobeDB.')
  await expect(page.getByTestId('preview')).toContainText('3 volumes')
})

test('adds a work by hand, with a cover from the computer, when nothing is found', async ({ page }) => {
  await routeSources(page, {})
  await newNovelList(page)
  await searchBox(page).fill('my obscure web novel')
  await expect(page.getByText('Nothing found for “my obscure web novel”.')).toBeVisible()
  await page.getByRole('button', { name: 'Add it by hand' }).click()

  const dialog = page.getByRole('dialog', { name: 'Add a work by hand' })
  await expect(dialog.getByRole('textbox', { name: 'Title' })).toHaveValue('my obscure web novel')
  await dialog.getByRole('textbox', { name: 'Title' }).fill('My Obscure Web Novel')
  await dialog.getByRole('spinbutton', { name: 'Year' }).fill('2019')
  await dialog.getByLabel('Cover image').setInputFiles({ name: 'cover.png', mimeType: 'image/png', buffer: solidPng(600, 900, COVER_RGB) })
  // Shrunk in the browser: a JPEG small enough to live in the list.
  await expect(dialog.getByTestId('manual-cover')).toHaveAttribute('src', /^data:image\/jpeg;base64,/)
  await dialog.getByRole('button', { name: 'Add to Unranked' }).click()

  const card = unranked(page).getByRole('button', { name: 'My Obscure Web Novel' })
  await expect(card).toBeVisible()
  await expect(page.getByTestId('preview')).toContainText('Added by hand')
  await expect(page.getByTestId('preview')).toContainText('2019')

  // Once in the list, the same title is refused.
  await page.getByRole('button', { name: 'Add it by hand' }).click()
  await dialog.getByRole('textbox', { name: 'Title' }).fill('my obscure web novel')
  await dialog.getByRole('button', { name: 'Add to Unranked' }).click()
  await expect(dialog).toContainText('is already in Unranked')
  await dialog.getByRole('button', { name: 'Cancel' }).click()

  // Its cover is kept with the list.
  await waitForSave(page)
  await page.reload()
  await expect(unranked(page).getByRole('button', { name: 'My Obscure Web Novel' }).locator('img')).toHaveAttribute('src', /^data:image\/jpeg;base64,/)
})
