/**
 * Limites par visiteur sur nos routes d'API (cf. server/utils/rateLimit.ts). Les pages ne sont pas
 * limitées, ni les couvertures déjà en cache : /api/img ne compte que celles qu'elle doit
 * télécharger.
 */
export default defineEventHandler((event) => {
  const path = event.path
  if (!path.startsWith('/api/') || path.startsWith('/api/img?')) return
  limitRate(event, 'api')
  if (path.startsWith('/api/mangaupdates/') || path.startsWith('/api/ranobedb/')) limitRate(event, 'search')
})
