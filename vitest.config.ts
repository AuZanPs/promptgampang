import path from 'node:path'
import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin'
import { defineConfig } from 'vitest/config'

export default defineConfig(async () => {
  const migrations = await readD1Migrations(path.join(__dirname, 'migrations'))
  return {
    plugins: [
      cloudflareTest({
        main: './src/worker/index.ts',
        wrangler: { configPath: './wrangler.jsonc' },
        miniflare: {
          bindings: {
            APP_URL: 'http://shop.test',
            MAYAR_API_BASE: 'https://mayar.test/hl/v2',
            MAYAR_API_KEY: 'test-mayar-key',
            MAYAR_WEBHOOK_PATH_SECRET: 'test-webhook-path-secret',
            BETTER_AUTH_SECRET: 'test-better-auth-secret-at-least-32-chars',
            DOWNLOAD_SIGNING_SECRET: 'test-download-secret-at-least-32-chars',
            ADMIN_EMAILS: 'owner@shop.test',
            RESEND_API_KEY: '',
            GOOGLE_CLIENT_ID: '',
            GOOGLE_CLIENT_SECRET: '',
            TEST_MIGRATIONS: migrations,
          },
        },
      }),
    ],
    test: {
      include: ['tests/**/*.test.ts'],
      setupFiles: ['./tests/setup.ts'],
      testTimeout: 15_000,
    },
  }
})
