import { test, expect } from "@playwright/test";

// En développement, sans service worker : vérifie le préchargement lui-même. Le cache du service worker (build de
// production) a été vérifié avec vite preview : voir la PR.
test("pages des modules chargées à la demande puis préchargées : ouvrables hors ligne sans avoir été ouvertes", async ({ page, context }) => {
  const pages: string[] = [];
  let enVol = 0;
  page.on("request", (r) => { enVol++; const m = /\/(\w+Page)\.tsx/.exec(r.url()); if (m) pages.push(m[1]); });
  page.on("requestfinished", () => enVol--);
  page.on("requestfailed", () => enVol--);
  await page.goto("#/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  // préchargement en arrière-plan, après l'affichage
  await expect.poll(() => [...new Set(pages)].sort(), { timeout: 15_000 }).toEqual(["CareerPage", "EcolePage", "ProductivitePage", "SportPage"]);
  // tout le préchargement est arrivé (chaque page et ce qu'elle importe) avant de couper le réseau
  await expect.poll(async () => { const avant = enVol; await page.waitForTimeout(400); return avant + enVol; }, { timeout: 15_000 }).toBe(0);

  await context.setOffline(true);
  await page.evaluate(() => { location.hash = "#/sport"; });
  await expect(page.getByRole("tablist", { name: "Sport" }).getByRole("tab", { name: "Mon programme" })).toBeVisible();
  await page.evaluate(() => { location.hash = "#/career"; });
  await expect(page.getByRole("tablist", { name: "Carrière" }).getByRole("tab", { name: "Candidatures" })).toBeVisible();
  await expect(page.getByText("Cet écran a rencontré un problème")).toHaveCount(0);
  await context.setOffline(false);
});

test("la palette propose toujours les onglets des modules (lus sans la page)", async ({ page }) => {
  await page.goto("#/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.keyboard.press("Control+K");
  const pal = page.getByRole("dialog", { name: "Palette de commandes" });
  await pal.getByRole("combobox").fill("sport progression");
  await expect(pal.getByRole("option").first()).toHaveText(/Sport : Progression/);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#\/sport\/progression$/);
  await expect(page.getByRole("tablist", { name: "Sport" }).getByRole("tab", { name: "Progression" })).toHaveAttribute("aria-selected", "true");
});

test("réseau coupé pendant le préchargement : « Chargement… », puis la page arrive seule au retour du réseau", async ({ page, context }) => {
  await page.goto("#/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await context.setOffline(true); // avant le préchargement (2 s après l'ouverture) : il échoue
  await page.waitForTimeout(3000);
  await page.evaluate(() => { location.hash = "#/sport"; });
  await expect(page.getByRole("status").filter({ hasText: "Chargement…" })).toBeVisible();
  await page.waitForTimeout(1000);
  await expect(page.getByRole("tablist", { name: "Sport" })).toHaveCount(0);
  await context.setOffline(false);
  await expect(page.getByRole("tablist", { name: "Sport" })).toBeVisible();
  await expect(page.getByText("Cet écran a rencontré un problème")).toHaveCount(0);
});

test("fichier introuvable en ligne (après un déploiement) : écran d'erreur, pas de chargement sans fin", async ({ page }) => {
  await page.route("**/src/modules/sport/SportPage.tsx*", (r) => r.fulfill({ status: 404, body: "" }));
  await page.goto("#/sport");
  await expect(page.getByRole("alert").filter({ hasText: "Cet écran a rencontré un problème" })).toBeVisible();
});

test("préchargement raté alors qu'on est en ligne (portail captif) : la page se charge quand même ensuite", async ({ page }) => {
  await page.route("**/src/modules/sport/SportPage.tsx*", (r) => r.fulfill({ status: 503, body: "" }));
  await page.goto("#/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.waitForTimeout(3500); // le préchargement (2 s) échoue
  await page.unroute("**/src/modules/sport/SportPage.tsx*");
  await page.evaluate(() => { location.hash = "#/sport"; });
  await expect(page.getByRole("tablist", { name: "Sport" })).toBeVisible();
});
