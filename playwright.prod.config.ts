import { defineConfig, devices } from "@playwright/test";

// Build de production servi par vite preview : seul endroit où le service worker tourne (hors ligne réel).
// Lancer après `npm run build` : npx playwright test -c playwright.prod.config.ts
const browser = process.env.CI ? {} : { channel: "msedge" };

export default defineConfig({
  testDir: "e2e-prod",
  timeout: 60_000,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: { baseURL: "http://localhost:4173/", storageState: "e2e-prod/etat-initial.json", ...browser, ...(process.env.CI ? { trace: "retain-on-first-failure" as const } : {}) },
  projects: [{ name: "pc", use: { ...devices["Desktop Chrome"], ...browser } }],
  webServer: { command: "npx vite preview --port 4173 --strictPort", url: "http://localhost:4173/", reuseExistingServer: false },
});
