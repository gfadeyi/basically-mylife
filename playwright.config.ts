import { defineConfig, devices } from "@playwright/test";

// En local : Edge déjà installé (pas de téléchargement) ; en CI : Chromium de Playwright.
const browser = process.env.CI ? {} : { channel: "msedge" };

export default defineConfig({
  testDir: "e2e",
  timeout: 30_000,
  fullyParallel: true,
  // CI (machine plus lente) : une seule relance ; un test qui ne passe qu'à la relance est signalé « flaky » dans le rapport
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  // état de départ : écran de bienvenue déjà vu (testé à part dans e2e/accueil.spec.ts)
  // CI : trace gardée pour le premier échec d'un test (même s'il passe à la relance), pour comprendre sans deviner
  use: { baseURL: "http://localhost:1420/", storageState: "e2e/etat-initial.json", ...browser, ...(process.env.CI ? { trace: "retain-on-first-failure" as const } : {}) },
  projects: [
    { name: "pc", use: { ...devices["Desktop Chrome"], ...browser } },
    { name: "telephone", use: { ...devices["Pixel 7"], ...browser } },
  ],
  webServer: { command: "npx vite --port 1420", url: "http://localhost:1420/", reuseExistingServer: !process.env.CI },
});
