import { defineConfig, devices } from "@playwright/test";

const APP_PORT = 3100;
const MOCK_PORT = Number(process.env.MOCK_PORT ?? 54399);
const mockUrl = `http://127.0.0.1:${MOCK_PORT}`;

/**
 * Browser tests against a production build of the site and a LOCAL mock of
 * Supabase (e2e/support/mock-supabase.mjs). Nothing here reaches a real Supabase
 * project: the variables below are set explicitly, and variables that already
 * exist in the environment win over `.env.local` files.
 * Tests against the real project are separate: playwright.real.config.ts.
 */
export default defineConfig({
  testDir: "./e2e/mock",
  fullyParallel: false, // one shared mock and one shared server
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: { baseURL: `http://localhost:${APP_PORT}`, trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      command: "node e2e/support/mock-supabase.mjs",
      url: `${mockUrl}/__control/health`,
      reuseExistingServer: !process.env.CI,
      env: { MOCK_PORT: String(MOCK_PORT) },
    },
    {
      command: `npm run build && npm run start -- --port ${APP_PORT}`,
      url: `http://localhost:${APP_PORT}/`,
      timeout: 300_000,
      reuseExistingServer: false,
      env: {
        NEXT_PUBLIC_SUPABASE_URL: mockUrl,
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_e2e_mock_key",
        // hCaptcha's documented public test key; the widget itself is stubbed in the tests.
        NEXT_PUBLIC_HCAPTCHA_SITE_KEY: "10000000-ffff-ffff-ffff-000000000001",
        NEXT_PUBLIC_SITE_URL: `http://localhost:${APP_PORT}`,
        NEXT_TELEMETRY_DISABLED: "1",
      },
    },
  ],
});
