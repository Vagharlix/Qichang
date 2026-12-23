import { DIRECT_CORS_HOSTS } from './images'
import { SOURCES } from './sources'

/** Les API que le navigateur appelle lui-même ; le reste passe par notre serveur. */
const BROWSER_API_ORIGINS = Object.values(SOURCES).flatMap(source => source.browserApi ?? [])

/**
 * Content-Security-Policy of every page. Scripts and styles stay on our own origin; inline ones are
 * allowed because Nuxt and the colour-mode switch use a few. Images: ours (proxy, data URLs of
 * covers added by hand, blobs of exports) and the two CDNs that send CORS headers.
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
 * Sent with every response in production (nuxt.config.ts). HSTS is left to the HTTPS reverse
 * proxy (deploy/Caddyfile): the app may also be served over plain HTTP on a local network.
 */
export const SECURITY_HEADERS: Readonly<Record<string, string>> = {
  'Content-Security-Policy': CONTENT_SECURITY_POLICY,
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
}
