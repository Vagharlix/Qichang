import { DIRECT_CORS_HOSTS } from './images'
import { SOURCES } from './sources'

/** Les API que le navigateur appelle lui-même ; le reste passe par notre serveur. */
const BROWSER_API_ORIGINS = Object.values(SOURCES).flatMap(source => source.browserApi ?? [])

/**
 * Content-Security-Policy de toutes les pages. Scripts et styles viennent de notre site ; ceux
 * écrits dans la page sont acceptés, car Nuxt et le changement de thème en utilisent quelques-uns.
 * Images : les nôtres (relais, data URL des couvertures ajoutées à la main, blobs des exports) et
 * les deux CDN qui envoient les en-têtes CORS.
 */
export const CONTENT_SECURITY_POLICY = [
  `default-src 'self'`,
  `script-src 'self' 'unsafe-inline'`,
  `style-src 'self' 'unsafe-inline'`,
  `img-src 'self' data: blob: ${DIRECT_CORS_HOSTS.map(host => `https://${host}`).join(' ')}`,
  `font-src 'self' data:`,
  `connect-src 'self' ${BROWSER_API_ORIGINS.join(' ')}`,
  `object-src 'none'`,
  `base-uri 'self'`,
  `form-action 'self'`,
  `frame-ancestors 'none'`,
].join('; ')

/**
 * Envoyés avec toutes les réponses en production (nuxt.config.ts). HSTS est laissé au proxy HTTPS
 * (deploy/Caddyfile) : le site peut aussi être servi en HTTP simple sur un réseau local.
 */
export const SECURITY_HEADERS: Readonly<Record<string, string>> = {
  'Content-Security-Policy': CONTENT_SECURITY_POLICY,
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
}
