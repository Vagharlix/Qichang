import { createError } from 'h3'

const USER_AGENT = 'TierMaker'
const TIMEOUT_MS = 10_000

/**
 * Petit quota de requêtes par hôte, pour qu'un site très utilisé reste bien en dessous des limites
 * des sources (RanobeDB demande 60 requêtes par minute au plus).
 */
const budgets = new Map<string, { perMinute: number, stamps: number[] }>([
  ['ranobedb.org', { perMinute: 50, stamps: [] }],
  ['api.mangaupdates.com', { perMinute: 60, stamps: [] }],
])

function takeBudget(host: string) {
  const budget = budgets.get(host)
  if (!budget) return
  const now = Date.now()
  budget.stamps = budget.stamps.filter(stamp => now - stamp < 60_000)
  if (budget.stamps.length >= budget.perMinute) {
    const retryAfter = Math.ceil((60_000 - (now - budget.stamps[0]!)) / 1000)
    throw createError({ statusCode: 503, statusMessage: 'Source busy', data: { retryAfter } })
  }
  budget.stamps.push(now)
}

/** Demande du JSON à une source ; ses échecs deviennent des erreurs HTTP que notre client comprend. */
export async function upstreamJson(url: string, init: RequestInit = {}): Promise<unknown> {
  const host = new URL(url).hostname
  takeBudget(host)
  let response: Response
  try {
    response = await fetch(url, {
      ...init,
      redirect: 'error',
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { 'User-Agent': USER_AGENT, 'Accept': 'application/json', ...init.headers },
    })
  }
  catch (cause) {
    throw createError({ statusCode: 502, statusMessage: `${host} unreachable`, cause })
  }
  if (response.status === 404) throw createError({ statusCode: 404, statusMessage: 'Not found' })
  if (response.status === 429) {
    const retryAfter = Number(response.headers.get('retry-after')) || 30
    throw createError({ statusCode: 503, statusMessage: 'Source busy', data: { retryAfter } })
  }
  if (!response.ok) throw createError({ statusCode: 502, statusMessage: `${host} answered ${response.status}` })
  try {
    return await response.json()
  }
  catch (cause) {
    throw createError({ statusCode: 502, statusMessage: `${host} sent invalid JSON`, cause })
  }
}
