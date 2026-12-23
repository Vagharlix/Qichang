import { createError, getQuery, getRouterParam, type H3Event } from 'h3'

/** Le paramètre de requête `q`, sans espaces autour et de longueur bornée. */
export function searchTerm(event: H3Event): string {
  const raw = getQuery(event).q
  const q = typeof raw === 'string' ? raw.trim().replace(/\s+/g, ' ') : ''
  if (q.length < 2 || q.length > 100) {
    throw createError({ statusCode: 400, statusMessage: 'Search terms must be 2 to 100 characters long' })
  }
  return q
}

/** Un paramètre de route numérique. */
export function numericId(event: H3Event, name = 'id'): string {
  const id = getRouterParam(event, name) ?? ''
  if (!/^\d{1,20}$/.test(id)) throw createError({ statusCode: 400, statusMessage: 'Invalid id' })
  return id
}
