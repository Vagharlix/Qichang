import { deflateSync, crc32 } from 'node:zlib'
import { expect, type Locator, type Page } from '@playwright/test'
import type { Category } from '../../shared/types/tierlist'

/** PNG RVB minimal d'une seule couleur : les tests ne téléchargent jamais de vraies couvertures. */
export function solidPng(width: number, height: number, [r, g, b]: [number, number, number]): Buffer {
  const chunk = (type: string, data: Buffer) => {
    const length = Buffer.alloc(4)
    length.writeUInt32BE(data.length)
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
    const crc = Buffer.alloc(4)
    crc.writeUInt32BE(crc32(body))
    return Buffer.concat([length, body, crc])
  }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header.set([8, 2, 0, 0, 0], 8) // 8 bits, couleurs vraies
  const row = Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: width }, () => [r, g, b]).flat())])
  const pixels = Buffer.concat(Array.from({ length: height }, () => row))
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(pixels)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

export const COVER_RGB: [number, number, number] = [200, 30, 90]

/**
 * Sert toutes les couvertures (CDN directs et route /api/img) depuis la mémoire. Comme sur le CDN
 * d'AniList, l'en-tête CORS n'est envoyé que si la requête porte un Origin (images `crossorigin`).
 * Les adresses qui contiennent un des `failing` répondent 404.
 */
export async function routeCovers(page: Page, failing: string[] = []) {
  const body = solidPng(46, 65, COVER_RGB)
  const handler = async (route: Parameters<Parameters<Page['route']>[1]>[0]) => {
    const url = decodeURIComponent(route.request().url())
    if (failing.some(part => url.includes(part))) {
      await route.fulfill({ status: 404, body: '' })
      return
    }
    const origin = await route.request().headerValue('origin')
    await route.fulfill({
      status: 200,
      body,
      headers: {
        'Content-Type': 'image/png',
        'Cache-Control': 'public, max-age=86400',
        'Vary': 'Origin',
        ...(origin ? { 'Access-Control-Allow-Origin': origin } : {}),
      },
    })
  }
  for (const pattern of ['https://s4.anilist.co/**', 'https://images.ranobedb.org/**', 'https://cdn.mangaupdates.com/**', '**/api/img?**']) {
    await page.route(pattern, handler)
  }
  // Kitsu ne connaît rien, sauf si un test dit le contraire : aucun test n'atteint la vraie API.
  await page.route('https://kitsu.app/**', route => route.fulfill({ headers: { 'Access-Control-Allow-Origin': '*' }, json: { data: [], included: [] } }))
}

/** Crée la liste d'exemple depuis la bibliothèque vide et l'ouvre. */
export async function openSample(page: Page) {
  await page.goto('/lists')
  await page.locator('#try-sample').click()
  await expect(page).toHaveURL(/\/lists\/[\w-]+$/)
  await expect(page.locator('#unranked-heading')).toContainText('(12)')
}

/** Crée une liste vide depuis la bibliothèque ; l'éditeur l'ouvre. */
export async function newList(page: Page, category: Category, title = '') {
  await page.goto('/lists')
  await page.locator('#new-list').click()
  await page.locator(`#new-list-form [role="radio"][value="${category}"]`).click()
  await page.locator('#new-list-title').fill(title)
  await page.locator('[form="new-list-form"]').click()
  await expect(page).toHaveURL(/\/lists\/[\w-]+$/)
}

/** Attend que l'enregistrement automatique ait écrit le dernier changement dans IndexedDB. */
export async function waitForSave(page: Page) {
  await expect(page.locator('#save-state')).toHaveAttribute('data-state', 'saved')
}

export const tier = (page: Page, index: number) => page.locator('[data-tier-id]').nth(index).locator('[data-container]')
export const unranked = (page: Page) => page.locator('[data-container="unranked"]')
/** Une œuvre de la liste, où qu'elle soit. */
export const card = (page: Page, id: string | undefined) => page.locator(`[data-item-id="${id}"]`)
/** Le bouton d'une ligne de tier, d'une carte de la bibliothèque ou d'un menu. */
export const action = (scope: Page | Locator, name: string) => scope.locator(`[data-action="${name}"]`)
export const tierLabels = (page: Page) => action(page, 'edit-tier').allInnerTexts()

export async function itemIds(container: Locator): Promise<string[]> {
  return container.locator('[data-item-id]').evaluateAll(els => els.map(el => (el as HTMLElement).dataset.itemId!))
}

interface DragOptions {
  x?: number
  y?: number
  /** Ce qui se passe pendant le glissement, juste avant de lâcher. */
  beforeDrop?: () => Promise<void>
}

/**
 * Glisse à la souris par petits pas. SortableJS (mode de repli) lit la position du pointeur toutes
 * les 50 ms : un saut instantané lui échapperait.
 */
export async function dragWithMouse(page: Page, source: Locator, target: Locator, { x = 30, y = 40, beforeDrop }: DragOptions = {}) {
  const from = (await source.boundingBox())!
  const to = (await target.boundingBox())!
  const start = { x: from.x + from.width / 2, y: from.y + from.height / 2 }
  const end = { x: to.x + x, y: to.y + y }
  await page.mouse.move(start.x, start.y)
  await page.mouse.down()
  for (let step = 1; step <= 12; step++) {
    await page.mouse.move(start.x + ((end.x - start.x) * step) / 12, start.y + ((end.y - start.y) * step) / 12)
    await page.waitForTimeout(25)
  }
  await page.waitForTimeout(120)
  await beforeDrop?.()
  await page.mouse.up()
}

/** Les titres des messages affichés brièvement (Reka les recopie aussi dans une zone cachée). */
export const toasts = (page: Page) => page.locator('[data-slot="viewport"] [data-slot="title"]')
