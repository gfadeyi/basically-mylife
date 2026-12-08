import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("réglages : prénom, thème clair, couleur d'un module, animations", async ({ page }) => {
  await page.goto("#/reglages");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^(Bonjour|Bon après-midi|Bonsoir|Encore debout)\.\d/);
  await page.getByLabel("Prénom ou surnom (affiché dans le bonjour)").fill("Sam");
  await page.getByLabel("Prénom ou surnom (affiché dans le bonjour)").blur();
  await expect(page.getByRole("heading", { level: 1 })).toContainText(", Sam.");
  await page.getByText("Clair", { exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "clair");
  await page.getByRole("group", { name: "Couleur de Sport" }).getByTitle("Violet").click();
  await page.getByLabel(/^Animations/).click();
  await expect(page.locator("html")).toHaveAttribute("data-motion", "off");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "clair");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(", Sam.");
  await expect(page.getByRole("group", { name: "Couleur de Sport" }).getByRole("radio", { name: "Violet" })).toBeChecked();
  // chaque réglage est une ligne à part : un changement n'écrase pas les autres (synchro « le plus récent gagne » par ligne)
  const rows = await page.evaluate(() => new Promise<string[]>((r) => { const o = indexedDB.open("basically-mylife"); o.onsuccess = () => { const q = o.result.transaction("hub_settings").objectStore("hub_settings").getAllKeys(); q.onsuccess = () => r((q.result as string[]).sort()); }; }));
  expect(rows).toEqual(["pref.accents", "pref.motion", "pref.name", "pref.theme"]);
});

test("accueil : déplacer, redimensionner, masquer puis réafficher une tuile", async ({ page }) => {
  await page.goto("#/");
  const titles = () => page.locator("main section[aria-label]").evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")));
  const before = await titles();
  await page.getByRole("button", { name: "Personnaliser" }).click();
  const second = before[1]!.replace(/ \(.*\)$/, "");
  await page.getByRole("button", { name: `Avancer ${second}` }).click();
  await expect.poll(async () => (await titles())[0]).toBe(before[1]);
  await page.getByLabel(`Taille de ${second}`).selectOption("l");
  await page.getByRole("button", { name: `Masquer ${second}` }).click();
  await expect(page.locator("main section[aria-label]", { hasText: second })).toHaveCount(0);
  await page.reload();
  await expect.poll(async () => (await titles()).includes(before[1])).toBe(false);
  await page.getByRole("button", { name: "Personnaliser" }).click();
  await page.getByRole("button", { name: `+ ${second}` }).click();
  await expect.poll(async () => (await titles())[0]).toBe(before[1]);
  await page.getByRole("button", { name: "Disposition d'origine" }).click();
  await expect.poll(titles).toEqual(before);
});

test("page Aujourd'hui et barre du bas sur téléphone", async ({ page, isMobile }) => {
  await page.goto("#/aujourdhui");
  await expect(page.getByRole("region", { name: /Todo du jour/ })).toBeVisible();
  await expect(page.getByRole("region", { name: /Cours du jour/ })).toBeVisible();
  await expect(page.getByRole("region", { name: /Séance du jour/ })).toBeVisible();
  const bottom = page.getByRole("navigation", { name: "Navigation principale" });
  if (isMobile) {
    await expect(bottom).toBeVisible();
    await bottom.getByRole("link", { name: "École" }).click();
    await expect(page).toHaveURL(/#\/ecole$/);
    await expect(bottom.getByRole("link", { name: "École" })).toHaveAttribute("aria-current", "page");
  } else {
    await expect(bottom).toBeHidden();
  }
});

test("accessibilité : accueil, Aujourd'hui, Réglages, en sombre et en clair", async ({ page }) => {
  for (const theme of ["Sombre", "Clair"]) {
    await page.goto("#/reglages");
    await page.getByText(theme, { exact: true }).click();
    for (const r of ["#/", "#/aujourdhui", "#/reglages", "#/ecole/devoirs", "#/career/stats", "#/sport"]) {
      await page.goto(r);
      await page.waitForTimeout(500);
      const res = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
      expect(res.violations.map((v) => `${theme} ${r}: ${v.id} ${v.nodes[0]?.target}`)).toEqual([]);
    }
  }
});
