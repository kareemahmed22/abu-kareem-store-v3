import { defineConfig, devices } from "@playwright/test";

// Credentials may live in a git-ignored `.env.e2e.local` (`.env*` is ignored), so
// the password never has to go through shell history or the chat.
try {
  process.loadEnvFile(".env.e2e.local");
} catch {
  // No file: variables come from the shell, or the tests skip.
}

/**
 * Tests against the REAL Supabase project, through a site you started yourself
 * (`npm run dev` with your `.env.local`, or the deployed site via E2E_BASE_URL).
 * Run: `npm run test:e2e:real`. Nothing is recorded: no trace, screenshot or video,
 * so the password cannot end up in an artifact.
 */
export default defineConfig({
  testDir: "./e2e/real",
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
    trace: "off",
    screenshot: "off",
    video: "off",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
