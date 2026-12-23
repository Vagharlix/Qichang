import type { H3Event } from 'h3'

export interface RateRule {
  /** Requêtes acceptées d'un coup. */
  capacity: number
  /** Requêtes acceptées par minute une fois cette réserve épuisée. */
  perMinute: number
}

export interface RateBucket {
  tokens: number
  updated: number
}

/**
 * Limites par visiteur (adresse IP). Larges pour une personne qui utilise le site, assez serrées
 * pour qu'un seul visiteur ne puisse ni épuiser les quotas des sources (cf. upstream.ts) ni remplir
 * le cache d'images.
 */
export const RATE_RULES = {
  /** Toutes les requêtes /api sauf les couvertures (recherches, fiches, icônes). */
  api: { capacity: 1000, perMinute: 600 },
  /** Routes MangaUpdates et RanobeDB : environ la moitié de leur quota par minute, au plus. */
  search: { capacity: 40, perMinute: 30 },
  /**
   * Couvertures que /api/img télécharge (celles déjà en cache ne sont pas limitées). La réserve
   * permet à l'export en image d'une liste de 2 000 œuvres de les demander toutes d'un coup.
   */
  imageFetch: { capacity: 2000, perMinute: 300 },
} satisfies Record<string, RateRule>

export type RateRuleName = keyof typeof RATE_RULES

/**
 * Fonction pure. Seau à jetons : remplit `bucket` pour le temps écoulé, puis prend un jeton.
 * Renvoie 0 quand la requête peut passer, sinon le nombre de secondes à attendre.
 */
export function takeToken(bucket: RateBucket, rule: RateRule, now: number): number {
  const elapsed = Math.max(0, now - bucket.updated)
  bucket.tokens = Math.min(rule.capacity, bucket.tokens + elapsed * rule.perMinute / 60_000)
  bucket.updated = now
  if (bucket.tokens >= 1) {
    bucket.tokens -= 1
    return 0
  }
  return Math.max(1, Math.ceil((1 - bucket.tokens) * 60 / rule.perMinute))
}

const MAX_BUCKETS = 20_000
const buckets = new Map<string, RateBucket>()

/**
 * Oublie les visiteurs dont le seau est de nouveau plein : ils en sont au même point qu'un nouveau
 * visiteur.
 */
function pruneBuckets(now: number) {
  for (const [key, bucket] of buckets) {
    const rule = RATE_RULES[key.slice(0, key.indexOf(':')) as RateRuleName]
    if (bucket.tokens + (now - bucket.updated) * rule.perMinute / 60_000 >= rule.capacity) buckets.delete(key)
  }
  // Toujours plein : trop d'adresses à la fois. Repartir de zéro plutôt que grossir sans limite.
  if (buckets.size >= MAX_BUCKETS) buckets.clear()
}

/**
 * L'adresse IP du visiteur. Derrière un proxy inverse (Caddy), mettre `NUXT_TRUST_PROXY=true` pour
 * utiliser l'adresse qu'il transmet ; jamais quand le port est joignable directement, car l'en-tête
 * pourrait être falsifié.
 */
function clientIp(event: H3Event): string {
  const trustProxy = String(useRuntimeConfig(event).trustProxy) === 'true'
  return getRequestIP(event, { xForwardedFor: trustProxy }) ?? 'unknown'
}

/** Lève un 429 (avec `Retry-After`) quand ce visiteur a épuisé le quota de la règle. */
export function limitRate(event: H3Event, name: RateRuleName): void {
  const rule = RATE_RULES[name]
  const key = `${name}:${clientIp(event)}`
  const now = Date.now()
  let bucket = buckets.get(key)
  if (!bucket) {
    if (buckets.size >= MAX_BUCKETS) pruneBuckets(now)
    bucket = { tokens: rule.capacity, updated: now }
    buckets.set(key, bucket)
  }
  const wait = takeToken(bucket, rule, now)
  if (wait > 0) {
    setResponseHeader(event, 'Retry-After', wait)
    throw createError({ statusCode: 429, statusMessage: 'Too many requests', data: { retryAfter: wait } })
  }
}
