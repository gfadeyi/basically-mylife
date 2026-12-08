import { defineConfig, devices } from "@playwright/test";

// En local : Edge déjà installé (pas de téléchargement) ; en CI : Chromium de Playwright.
const browser = process.env.CI ? {} : { channel: "msedge" };

export default defineConfig({
  testDir: "e2e",
  timeout: 30_000,
  fullyParallel: true,
  reporter: process.env.CI ? "github" : "list",
  use: { baseURL: "http://localhost:1420/", ...browser },
  projects: [
    { name: "pc", use: { ...devices["Desktop Chrome"], ...browser } },
    { name: "telephone", use: { ...devices["Pixel 7"], ...browser } },
  ],
  webServer: { command: "npx vite --port 1420", url: "http://localhost:1420/", reuseExistingServer: !process.env.CI },
});
