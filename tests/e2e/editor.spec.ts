import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'
import { action, card, COVER_RGB, dragWithMouse, itemIds, openSample, routeCovers, tier, tierLabels, toasts, unranked, waitForSave } from './helpers'

test.beforeEach(async ({ page }) => {
  await routeCovers(page)
})

async function tierId(page: Page, index: number) {
  return (await page.locator('[data-tier-id]').nth(index).getAttribute('data-tier-id'))!
}

/** Ouvre l'éditeur d'un tier. Celui d'un autre tier peut encore être en train de disparaître. */
async function openTierEditor(page: Page, index: number) {
  const id = await tierId(page, index)
  await action(page.locator(`[data-tier-id="${id}"]`), 'edit-tier').click()
  return page.locator(`[data-tier-editor="${id}"]`)
}

test('drags covers from Unranked into tiers and reorders them', async ({ page }) => {
  await openSample(page)
  const [first, second] = await itemIds(unranked(page))

  await dragWithMouse(page, card(page, first), tier(page, 0))
  await expect.poll(() => itemIds(tier(page, 0))).toEqual([first])
  await expect(page.locator('#unranked-heading')).toContainText('(11)')
  await expect(page.locator('[data-item-id]')).toHaveCount(12)

  // Dépose la deuxième couverture avant la première (bord gauche du tier).
  await dragWithMouse(page, card(page, second), card(page, first), { x: 5, y: 50 })
  await expect.poll(() => itemIds(tier(page, 0))).toEqual([second, first])
  await expect(page.locator('[data-item-id]')).toHaveCount(12)
})

test('moves covers with the keyboard and keeps the focus on them', async ({ page }) => {
  await openSample(page)
  const [a, b] = await itemIds(unranked(page))
  const item = card(page, a)

  await item.focus()
  await page.keyboard.press('2')
  await expect.poll(() => itemIds(tier(page, 1))).toEqual([a])
  await expect(item).toBeFocused()
  await expect(page.locator('#announcement')).toContainText('tier A, position 1')

  await page.keyboard.press('Alt+ArrowUp')
  await expect.poll(() => itemIds(tier(page, 0))).toEqual([a])
  await expect(item).toBeFocused()

  await card(page, b).focus()
  await page.keyboard.press('1')
  await page.keyboard.press('Alt+ArrowLeft')
  await expect.poll(() => itemIds(tier(page, 0))).toEqual([b, a])

  await page.keyboard.press('0')
  await expect.poll(() => itemIds(unranked(page)).then(ids => ids.at(-1))).toBe(b)

  await page.keyboard.press('Delete')
  await expect(card(page, b)).toHaveCount(0)
  await expect(page.locator('#unranked-heading')).toContainText('(10)')
})

test('moves a cover from the context menu and the details panel', async ({ page }) => {
  await openSample(page)
  const [a] = await itemIds(unranked(page))
  const item = card(page, a)

  await item.click({ button: 'right' })
  await page.locator('[role="menuitem"][aria-haspopup="menu"]').hover()
  await page.locator(`[role="menuitem"][data-move-to="${await tierId(page, 3)}"]`).click()
  await expect.poll(() => itemIds(tier(page, 3))).toEqual([a])

  await item.click()
  const details = page.locator('#preview')
  await expect(details).toHaveAttribute('data-kind', 'item')
  await expect(details.getByRole('heading')).toHaveText('Classroom of the Elite')
  await expect(details.locator('a[href="https://anilist.co/manga/94970"]')).toBeVisible()
  await details.locator(`[data-move-to="${await tierId(page, 5)}"]`).click()
  await expect.poll(() => itemIds(tier(page, 5))).toEqual([a])
})

test('edits, adds and deletes tiers', async ({ page }) => {
  await openSample(page)
  const [a] = await itemIds(unranked(page))
  await card(page, a).focus()
  await page.keyboard.press('2')

  const second = page.locator(`[data-tier-id="${await tierId(page, 1)}"]`)
  const editor = await openTierEditor(page, 1)
  await editor.locator('input[type="text"]').fill('Great')
  await editor.locator('[data-color="#7f7fff"]').click()
  await page.keyboard.press('Escape')
  await expect(action(second, 'edit-tier')).toHaveText('Great')
  await expect(action(second, 'edit-tier')).toHaveCSS('background-color', 'rgb(127, 127, 255)')

  await action(await openTierEditor(page, 1), 'delete-tier').click()
  await expect(page.locator('[data-tier-id]')).toHaveCount(5)
  await expect.poll(() => itemIds(unranked(page)).then(ids => ids.at(-1))).toBe(a)

  await page.locator('#add-tier').click()
  await expect.poll(() => tierLabels(page)).toEqual(['S', 'B', 'C', 'D', 'F', 'New'])

  // Tier ajouté depuis un autre, au-dessus ou au-dessous, et renommé à tout moment.
  await action(await openTierEditor(page, 0), 'add-above').click()
  await expect.poll(() => tierLabels(page)).toEqual(['New', 'S', 'B', 'C', 'D', 'F', 'New'])
  await (await openTierEditor(page, 0)).locator('input[type="text"]').fill('God tier')
  await page.keyboard.press('Escape')
  await expect.poll(() => tierLabels(page)).toEqual(['God tier', 'S', 'B', 'C', 'D', 'F', 'New'])
})

test('moves a tier by dragging its handle, with its covers', async ({ page }) => {
  await openSample(page)
  const [a] = await itemIds(unranked(page))
  await card(page, a).focus()
  await page.keyboard.press('4')

  const handle = page.locator('[data-tier-id]').nth(3).locator('.tier-handle')
  await dragWithMouse(page, handle, page.locator('[data-tier-id]').first(), { x: 10, y: 5 })
  await expect.poll(() => tierLabels(page)).toEqual(['C', 'S', 'A', 'B', 'D', 'F'])
  expect(await itemIds(tier(page, 0))).toEqual([a])
  await expect(page.locator('#announcement')).toHaveText('Tier C is now 1 of 6')

  // Les flèches font la même chose au clavier.
  await action(page.locator('[data-tier-id]').first(), 'move-down').click()
  await expect.poll(() => tierLabels(page)).toEqual(['S', 'C', 'A', 'B', 'D', 'F'])
})

test('undoes and redoes a drag, a removal, a deleted tier and a renaming, one step each', async ({ page }) => {
  await openSample(page)
  const start = await itemIds(unranked(page))
  const [a, b] = start
  const undo = page.locator('#undo')
  const redo = page.locator('#redo')
  await expect(undo).toBeDisabled()
  await expect(redo).toBeDisabled()

  // Un glissement d'un conteneur à l'autre est une seule étape.
  await dragWithMouse(page, card(page, a), tier(page, 0))
  await expect.poll(() => itemIds(tier(page, 0))).toEqual([a])
  await page.keyboard.press('Control+z')
  await expect.poll(() => itemIds(unranked(page))).toEqual(start)
  await expect(tier(page, 0).locator('[data-item-id]')).toHaveCount(0)
  await expect(card(page, a)).toBeFocused()
  await expect(page.locator('#announcement')).toContainText('Classroom of the Elite: Unranked, position 1')
  await expect(undo).toBeDisabled()
  await page.keyboard.press('Control+y')
  await expect.poll(() => itemIds(tier(page, 0))).toEqual([a])
  await expect(redo).toBeDisabled()

  // Une œuvre retirée revient à sa place, avec le focus.
  await card(page, b).focus()
  await page.keyboard.press('Delete')
  await expect(card(page, b)).toHaveCount(0)
  await page.keyboard.press('Control+z')
  await expect(card(page, b)).toBeFocused()
  await expect.poll(() => itemIds(unranked(page))).toEqual(start.slice(1))

  // Un tier supprimé revient avec sa couverture. Le bouton garde le focus.
  await action(await openTierEditor(page, 0), 'delete-tier').click()
  await expect.poll(() => tierLabels(page)).toEqual(['A', 'B', 'C', 'D', 'F'])
  await undo.click()
  await expect.poll(() => tierLabels(page)).toEqual(['S', 'A', 'B', 'C', 'D', 'F'])
  await expect.poll(() => itemIds(tier(page, 0))).toEqual([a])
  await expect(undo).toBeFocused()

  // Un nom tapé lettre par lettre est une seule étape ; dans le champ, Ctrl+Z reste celui du texte.
  const label = (await openTierEditor(page, 1)).locator('input[type="text"]')
  await label.press('End')
  await label.pressSequentially('BCD')
  await expect.poll(() => tierLabels(page)).toEqual(['S', 'ABCD', 'B', 'C', 'D', 'F'])
  await label.press('Control+z')
  await expect.poll(() => itemIds(tier(page, 0))).toEqual([a])
  await label.fill('Great')
  await page.keyboard.press('Escape')
  await expect(label).toHaveCount(0)
  await page.keyboard.press('Control+z')
  await expect.poll(() => tierLabels(page)).toEqual(['S', 'A', 'B', 'C', 'D', 'F'])
  await page.keyboard.press('Control+Shift+z')
  await expect.poll(() => tierLabels(page)).toEqual(['S', 'Great', 'B', 'C', 'D', 'F'])

  // Une couleur personnalisée s'annule aussi, sans quitter l'éditeur du tier.
  const first = action(page.locator('[data-tier-id]').first(), 'edit-tier')
  const custom = (await openTierEditor(page, 0)).locator('input[type="color"]')
  await custom.focus()
  await custom.fill('#00ff00')
  await expect(first).toHaveCSS('background-color', 'rgb(0, 255, 0)')
  await page.keyboard.press('Control+z')
  await expect(first).toHaveCSS('background-color', 'rgb(255, 127, 127)')
  await expect(custom).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(custom).toHaveCount(0)

  // Un nouveau changement après une annulation remplace ce qui pouvait être rétabli.
  await page.keyboard.press('Control+z')
  await page.locator('#add-tier').click()
  await expect(redo).toBeDisabled()

  // L'état annulé est enregistré comme un autre ; l'historique, lui, s'arrête avec la page.
  await page.keyboard.press('Control+z')
  await waitForSave(page)
  await page.reload()
  await expect.poll(() => tierLabels(page)).toEqual(['S', 'A', 'B', 'C', 'D', 'F'])
  await expect.poll(() => itemIds(tier(page, 0))).toEqual([a])
  await expect(undo).toBeDisabled()
})

test('ignores undo while a cover is dragged or a window hides the list', async ({ page }) => {
  await openSample(page)
  const [a, b] = await itemIds(unranked(page))
  await card(page, a).focus()
  await page.keyboard.press('1')

  await dragWithMouse(page, card(page, b), tier(page, 1), { beforeDrop: () => page.keyboard.press('Control+z') })
  await expect.poll(() => itemIds(tier(page, 1))).toEqual([b])
  await expect.poll(() => itemIds(tier(page, 0))).toEqual([a])
  await expect(page.locator('[data-item-id]')).toHaveCount(12)

  await page.locator('#open-import').click()
  await page.locator('#import-form [role="radio"][value="mal"]').click()
  await page.keyboard.press('Control+z')
  await page.keyboard.press('Escape')
  await expect(page.locator('#import-form')).toHaveCount(0)
  await expect.poll(() => itemIds(tier(page, 1))).toEqual([b])
  await page.keyboard.press('Control+z')
  await expect(tier(page, 1).locator('[data-item-id]')).toHaveCount(0)
})

function pngSize(png: Buffer) {
  expect(png.subarray(0, 8)).toEqual(Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]))
  return { width: png.readUInt32BE(16), height: png.readUInt32BE(20) }
}

test('exports a PNG with the covers drawn on it', async ({ page }) => {
  await openSample(page)
  const ids = await itemIds(unranked(page))
  for (const [index, key] of ['1', '1', '1', '2'].entries()) {
    await card(page, ids[index]).focus()
    await page.keyboard.press(key)
  }

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#export-image').click(),
  ])
  expect(download.suggestedFilename()).toBe('light-novels-sample.png')
  const png = await readFile((await download.path())!)
  // 5 couvertures par ligne (minimum), couvertures moyennes, 6 tiers, échelle 2 : voir
  // computeExportLayout.
  expect(pngSize(png)).toEqual({ width: (32 + 100 + 5 * 80) * 2, height: 795 * 2 })
  await expect(toasts(page)).toHaveCount(0)

  // Décode l'image exportée dans le navigateur et lit un pixel de la première couverture du tier S.
  const pixel = await page.evaluate(async (base64) => {
    const image = new Image()
    image.src = `data:image/png;base64,${base64}`
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = image.width
    canvas.height = image.height
    const ctx = canvas.getContext('2d')!
    ctx.drawImage(image, 0, 0)
    return Array.from(ctx.getImageData((16 + 100 + 40) * 2, (60 + 30) * 2, 1, 1).data.slice(0, 3))
  }, png.toString('base64'))
  expect(pixel).toEqual(COVER_RGB)
})

test('exports a lighter JPEG from the Share menu', async ({ page }) => {
  await openSample(page)
  const [first] = await itemIds(unranked(page))
  await card(page, first).focus()
  await page.keyboard.press('1')

  await action(page, 'share').click()
  // Le menu tient son nom du bouton : un `id` posé sur celui-ci romprait le lien.
  await expect(page.getByRole('menu')).toHaveAccessibleName(/./)
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('[data-share="jpg"]').click(),
  ])
  expect(download.suggestedFilename()).toBe('light-novels-sample.jpg')
  const jpeg = await readFile((await download.path())!)
  expect(jpeg.subarray(0, 3)).toEqual(Buffer.from([0xFF, 0xD8, 0xFF]))

  // Même taille que le PNG, et la première couverture du tier S y est (le JPEG perd un peu : à peu
  // près la même couleur).
  const { width, height, pixel } = await page.evaluate(async (base64) => {
    const image = new Image()
    image.src = `data:image/jpeg;base64,${base64}`
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = image.width
    canvas.height = image.height
    const ctx = canvas.getContext('2d')!
    ctx.drawImage(image, 0, 0)
    return { width: image.width, height: image.height, pixel: Array.from(ctx.getImageData((16 + 100 + 40) * 2, (60 + 30) * 2, 1, 1).data.slice(0, 3)) }
  }, jpeg.toString('base64'))
  expect({ width, height }).toEqual({ width: (32 + 100 + 5 * 80) * 2, height: 795 * 2 })
  pixel.forEach((value, index) => expect(Math.abs(value - COVER_RGB[index]!)).toBeLessThanOrEqual(8))
})

test('draws a placeholder and warns when a cover cannot be loaded', async ({ page }) => {
  await page.unrouteAll()
  await routeCovers(page, ['i409427.png'])
  await openSample(page)

  await page.locator('#include-unranked').click()
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#export-image').click(),
  ])
  const png = await readFile((await download.path())!)
  expect(pngSize(png).width).toBe((32 + 100 + 10 * 80) * 2)
  await expect(toasts(page)).toHaveText(/^1 /)
})
