// Captures du README (docs/assets), prises sur un serveur lancé avec de vraies données :
//   pnpm build && node .output/server/index.mjs &
//   node scripts/readme-screens.mjs            # BASE_URL=http://localhost:3000 OUT_DIR=docs/assets
// Il faut le réseau (AniList, RanobeDB, MangaUpdates et leurs couvertures). Dans une session cloud,
// lancer le serveur avec NODE_USE_ENV_PROXY=1.
import { mkdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from '@playwright/test'

const BASE_URL = process.env.BASE_URL ?? 'http://localhost:3000'
const OUT_DIR = process.env.OUT_DIR ?? 'docs/assets'

/** Un export MyAnimeList de séries connues, aux notes variées : ce n'est la liste de personne. */
const MAL_SCORES = [
  [5114, 10], [9253, 10], [52991, 10], [37521, 9], [11061, 9], [1, 9], [19, 9], [16498, 8], [1535, 8], [32281, 8],
  [199, 9], [28851, 8], [33352, 8], [40748, 7], [44511, 7], [50265, 7], [31240, 7], [30276, 6], [21, 8], [38000, 6],
  [20, 5], [31964, 5], [35849, 4], [39535, 7],
]
const MAL_EXPORT = `<?xml version="1.0" encoding="UTF-8" ?>
<myanimelist><myinfo><user_export_type>1</user_export_type></myinfo>
${MAL_SCORES.map(([id, score]) => `<anime><series_animedb_id>${id}</series_animedb_id><series_title><![CDATA[#${id}]]></series_title><my_score>${score}</my_score><my_status>Completed</my_status></anime>`).join('\n')}
</myanimelist>`

async function settle(page, ms = 1500) {
  await page.waitForLoadState('networkidle').catch(() => {})
  await page.waitForTimeout(ms)
}

async function newList(page, category, title) {
  await page.goto(`${BASE_URL}/lists`)
  await page.locator('#new-list').click()
  await page.locator(`#new-list-form [role="radio"][value="${category}"]`).click()
  await page.locator('#new-list-title').fill(title)
  await page.locator('[form="new-list-form"]').click()
  await page.waitForURL(/\/lists\/[\w-]+$/)
}

async function importMal(page, { screenshot } = {}) {
  await page.locator('#open-import').click()
  await page.locator('#import-form [role="radio"][value="mal"]').click()
  await page.locator('#mal-file').setInputFiles({ name: 'animelist.xml', mimeType: 'text/xml', buffer: Buffer.from(MAL_EXPORT) })
  await page.locator('[form="import-form"]').click()
  await page.locator('#import-review').waitFor({ timeout: 60_000 })
  await page.locator('#import-review [role="radio"][value="score"]').click()
  if (screenshot) await screenshot(page.getByRole('dialog'))
  await page.locator('#import-confirm').click()
  // Laisse disparaître la notification « works imported » avant la capture suivante.
  const toast = page.locator('[data-slot="viewport"] [data-slot="title"]')
  await toast.waitFor()
  await toast.waitFor({ state: 'hidden', timeout: 15_000 })
  await settle(page)
}

async function shot(target, name) {
  await target.screenshot({ path: join(OUT_DIR, name), type: 'jpeg', quality: 80 })
  console.log('saved', name)
}

await mkdir(OUT_DIR, { recursive: true })
const browser = await chromium.launch()

// Ordinateur
const desktop = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1.5, colorScheme: 'light' })
const page = await desktop.newPage()

await newList(page, 'anime', 'Anime I have finished')
await importMal(page, { screenshot: dialog => shot(dialog, 'import.jpg') })
await page.locator('[data-tier-id]').first().locator('[data-item-id]').first().click()
await settle(page)
await page.evaluate(() => window.scrollTo(0, 0))
await shot(page, 'hero.jpg')

// Exporte l'image, puis l'affiche à une taille lisible.
const download = page.waitForEvent('download')
await page.locator('#export-image').click()
const png = await readFile(await (await download).path())
const viewer = await desktop.newPage()
await viewer.setContent(`<body style="margin:0;background:#fff"><img id="png" style="width:1000px;display:block" src="data:image/png;base64,${png.toString('base64')}"></body>`)
await viewer.waitForTimeout(500)
await shot(viewer.locator('#png'), 'export.jpg')
await viewer.close()

await newList(page, 'novel', 'Light novels')
await page.locator('#search-terms').fill('apothecary diaries')
await page.locator('#search-results').waitFor({ timeout: 30_000 })
await settle(page, 2500)
await page.locator('[data-result]').first().click()
await settle(page)
await page.setViewportSize({ width: 1280, height: 700 })
await shot(page, 'search.jpg')
await page.setViewportSize({ width: 1280, height: 900 })
await page.locator('#preview [data-move-to]').first().click()
for (const [terms, tier] of [['mushoku tensei', 1], ['spice and wolf', 1], ['overlord', 2]]) {
  await page.locator('#search-terms').fill(terms)
  await page.locator('[data-result]').first().waitFor({ timeout: 30_000 })
  await settle(page, 2000)
  await page.locator('[data-result]').first().click()
  await page.locator('#preview [data-move-to]').nth(tier).click()
}
await settle(page)

await page.goto(`${BASE_URL}/lists`)
await settle(page)
await page.setViewportSize({ width: 1280, height: 420 })
await shot(page, 'library.jpg')
await desktop.close()

await browser.close()

