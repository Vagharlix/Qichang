import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'
import { action, card, itemIds, newList, openSample, routeCovers, tier, toasts, unranked, waitForSave } from './helpers'

test.beforeEach(async ({ page }) => {
  await routeCovers(page)
})

test('keeps changes after a reload', async ({ page }) => {
  await openSample(page)
  const [a] = await itemIds(unranked(page))
  await card(page, a).focus()
  await page.keyboard.press('1')
  await page.locator('#list-title').fill('My light novels')
  await waitForSave(page)

  await page.reload()
  await expect.poll(() => itemIds(tier(page, 0))).toEqual([a])
  await expect(page.locator('#list-title')).toHaveValue('My light novels')
  await expect(page).toHaveTitle('My light novels · TierMaker')
})

test('keeps a change made just before leaving the page', async ({ page }) => {
  await openSample(page)
  await waitForSave(page)
  const [a, b] = await itemIds(unranked(page))
  await card(page, a).focus()
  await page.keyboard.press('2')
  // Sans attendre l'enregistrement automatique : page rechargée, puis autre adresse.
  await page.reload()
  await expect.poll(() => itemIds(tier(page, 1))).toEqual([a])

  const url = page.url()
  await card(page, b).focus()
  await page.keyboard.press('2')
  await page.goto('/about')
  await page.goto(url)
  await expect.poll(() => itemIds(tier(page, 1))).toEqual([a, b])
})

test('looking at a list does not count as changing it', async ({ page }) => {
  await openSample(page)
  const older = page.url().split('/').at(-1)!
  await waitForSave(page)
  await newList(page, 'manhwa', 'Newer')
  const newer = page.url().split('/').at(-1)!

  const order = () => page.locator('[data-list-id]').evaluateAll(cards => cards.map(card => card.getAttribute('data-list-id')))
  await page.locator('nav a[href="/lists"]').click()
  await expect.poll(order).toEqual([newer, older])
  await page.locator(`[data-list-id="${older}"]`).getByRole('link').click()
  await expect(page.locator('#unranked-heading')).toContainText('(12)')
  const [a] = await itemIds(unranked(page))
  await page.locator('nav a[href="/lists"]').click()
  await expect.poll(order).toEqual([newer, older])

  // Un vrai changement, lui, fait remonter la liste.
  await page.locator(`[data-list-id="${older}"]`).getByRole('link').click()
  await card(page, a).focus()
  await page.keyboard.press('1')
  await page.locator('nav a[href="/lists"]').click()
  await expect.poll(order).toEqual([older, newer])
})

test('creates, renames, duplicates and deletes lists from the library', async ({ page }) => {
  await newList(page, 'manhwa', 'Webtoons')
  await expect(page.locator('[data-category="manhwa"]')).toBeVisible()
  await expect(page.locator('[data-tier-id]')).toHaveCount(6)

  await page.locator('nav a[href="/lists"]').click()
  const lists = page.locator('[data-list-id]')
  await expect(lists).toHaveCount(1)
  await expect(lists.getByRole('heading')).toHaveText('Webtoons')
  const original = await lists.getAttribute('data-list-id')

  await action(lists, 'menu').click()
  await action(page, 'rename').click()
  await page.locator('#rename-title').fill('Best webtoons')
  await page.locator('[form="rename-form"]').click()
  await expect(lists.getByRole('heading')).toHaveText('Best webtoons')

  await action(lists, 'menu').click()
  await action(page, 'duplicate').click()
  await expect(lists).toHaveCount(2)
  const copy = page.locator(`[data-list-id]:not([data-list-id="${original}"])`)
  await expect(copy.getByRole('heading')).toContainText('Best webtoons')

  await action(copy, 'menu').click()
  await action(page, 'delete').click()
  await page.locator('#confirm-delete').click()
  await expect(lists).toHaveCount(1)
  await expect(lists).toHaveAttribute('data-list-id', original!)
})

test('shares a list as a file that a friend imports', async ({ page, browser, baseURL }) => {
  await openSample(page)
  const [a] = await itemIds(unranked(page))
  await card(page, a).focus()
  await page.keyboard.press('2')
  await waitForSave(page)

  await action(page, 'share').click()
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('[data-share="json"]').click(),
  ])
  expect(download.suggestedFilename()).toBe('light-novels-sample.json')
  const json = JSON.parse(await readFile((await download.path())!, 'utf8'))
  expect(json).toMatchObject({ schemaVersion: 1, category: 'novel', exportedBy: 'TierMaker' })

  // L'ami, dans un autre navigateur : l'importe depuis My tierlists et l'ouvre depuis le message.
  const friend = await browser.newPage({ baseURL })
  await routeCovers(friend)
  await friend.goto('/lists')
  await friend.locator('#import-json').setInputFiles((await download.path())!)
  await expect(toasts(friend)).toContainText('Light novels (sample)')
  // Le message mène à la liste importée.
  await friend.getByRole('listitem').locator('a[href^="/lists/"]').click()
  await expect(friend).toHaveURL(/\/lists\/[\w-]+$/)
  await expect.poll(() => itemIds(tier(friend, 1)).then(ids => ids.length)).toBe(1)

  // Déposé sur la page, le fichier est importé aussi.
  const bytes = [...await readFile((await download.path())!)]
  await friend.goto('/lists')
  await expect(friend.locator('[data-list-id]')).toHaveCount(1)
  const dropped = await friend.evaluateHandle((data) => {
    const transfer = new DataTransfer()
    transfer.items.add(new File([new Uint8Array(data)], 'light-novels-sample.json', { type: 'application/json' }))
    return transfer
  }, bytes)
  await friend.locator('main').dispatchEvent('dragenter', { dataTransfer: dropped })
  await friend.locator('main').dispatchEvent('drop', { dataTransfer: dropped })
  await expect(friend.locator('[data-list-id]')).toHaveCount(2)
  await friend.close()
})

test('backs up every list in one file and restores it elsewhere, without duplicates', async ({ page, browser, baseURL }) => {
  // Rien à sauvegarder dans une bibliothèque vide.
  await page.goto('/lists')
  await expect(page.locator('#try-sample')).toBeVisible()
  await expect(page.locator('#back-up')).toHaveCount(0)

  await openSample(page)
  const [a] = await itemIds(unranked(page))
  await card(page, a).focus()
  await page.keyboard.press('2')
  await waitForSave(page)
  await newList(page, 'manhwa', 'Webtoons')
  await page.locator('nav a[href="/lists"]').click()
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#back-up').click(),
  ])
  expect(download.suggestedFilename()).toMatch(/^tiermaker-backup-\d{4}-\d{2}-\d{2}\.json$/)
  const file = (await download.path())!

  // Dans un autre navigateur, tout revient, avec le classement.
  const elsewhere = await browser.newPage({ baseURL })
  await routeCovers(elsewhere)
  const lists = elsewhere.locator('[data-list-id]')
  await elsewhere.goto('/lists')
  await elsewhere.locator('#import-json').setInputFiles(file)
  await expect(lists).toHaveCount(2)
  await expect(toasts(elsewhere)).toHaveCount(1)
  await lists.filter({ hasText: 'Light novels (sample)' }).getByRole('link').click()
  await expect.poll(() => itemIds(tier(elsewhere, 1))).toEqual([a])

  // Restaurée encore, la sauvegarde ne remet que la liste supprimée entre-temps.
  await elsewhere.goto('/lists')
  await action(lists.filter({ hasText: 'Webtoons' }), 'menu').click()
  await action(elsewhere, 'delete').click()
  await elsewhere.locator('#confirm-delete').click()
  await expect(lists).toHaveCount(1)
  await elsewhere.locator('#import-json').setInputFiles(file)
  await expect(lists).toHaveCount(2)
  await expect(lists.filter({ hasText: 'Webtoons' })).toHaveCount(1)
  await elsewhere.close()
})

test('refuses a file that is not a tierlist', async ({ page }) => {
  await page.goto('/lists')
  await page.locator('#import-json').setInputFiles({ name: 'other.json', mimeType: 'application/json', buffer: Buffer.from('{"hello":"world"}') })
  await expect(toasts(page)).toBeVisible()
  await expect(page.locator('[data-list-id]')).toHaveCount(0)
})

test('shows a clear message for an unknown list and redirects the old editor URL', async ({ page }) => {
  await page.goto('/lists/does-not-exist')
  await expect(page.locator('#list-unavailable')).toHaveAttribute('data-status', 'missing')
  await page.goto('/editor')
  await expect(page).toHaveURL(/\/lists$/)
})

async function coversFromLibraryToExport(page: Page) {
  // La carte de la bibliothèque charge les couvertures en premier ; l'éditeur et l'export ne
  // doivent pas recevoir une réponse en cache sans en-têtes CORS (voir CoverImage.vue).
  await openSample(page)
  await page.locator('nav a[href="/lists"]').click()
  await expect(page.locator('[data-list-id] img')).toHaveCount(5)
  await expect.poll(() => page.locator('[data-list-id] img').evaluateAll(imgs => imgs.every(img => (img as HTMLImageElement).complete && (img as HTMLImageElement).naturalWidth > 0))).toBe(true)

  await page.locator('[data-list-id]').getByRole('link').click()
  await page.locator('#include-unranked').click()
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#export-image').click(),
  ])
  expect(download.suggestedFilename()).toBe('light-novels-sample.png')
  await expect(toasts(page)).toHaveCount(0)
  await expect(page.locator('[data-item-id] img')).toHaveCount(12)
  await expect.poll(() => page.locator('[data-item-id] img').evaluateAll(imgs => imgs.every(img => (img as HTMLImageElement).naturalWidth > 0))).toBe(true)
}

test('covers shown in the library can still be drawn in the PNG export', async ({ page }) => {
  await coversFromLibraryToExport(page)
})

test.describe('with the real image CDNs', () => {
  // Test sur le réseau, désactivé par défaut : E2E_LIVE=1 (le serveur doit pouvoir sortir pour
  // /api/img). Les réponses interceptées ne passent pas par le cache HTTP du navigateur : seuls les
  // vrais CDN reproduisent le piège du cache CORS d'AniList.
  test.skip(!process.env.E2E_LIVE, 'set E2E_LIVE=1 to run against AniList, RanobeDB and MangaUpdates')

  test('covers shown in the library can still be drawn in the PNG export', async ({ page }) => {
    await page.unrouteAll()
    await coversFromLibraryToExport(page)
  })
})
