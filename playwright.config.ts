import { defineConfig, devices } from '@playwright/test'

const port = Number(process.env.E2E_PORT ?? 3000)
// E2E_PREVIEW=1 teste le build de production (lancer `pnpm build` avant) ; sinon, le serveur de
// développement.
const command = process.env.E2E_PREVIEW
  ? 'node .output/server/index.mjs'
  : `pnpm exec nuxt dev --port ${port}`

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${port}`,
    trace: 'off',
  },
  projects: [
    // Le site est fait pour les ordinateurs. Assez haut pour que les six tiers et Unranked soient à
    // l'écran ensemble pendant un glissement.
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 1200 } } },
  ],
  webServer: {
    command,
    url: `http://localhost:${port}/editor`,
    env: { PORT: String(port) },
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
})
