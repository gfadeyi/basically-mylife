import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test.use({ storageState: { cookies: [], origins: [] } }); // vraiment un premier lancement

test("premier lancement : bienvenue, prénom et thème, puis plus jamais", async ({ page }) => {
  await page.goto("/");
  const d = page.getByRole("dialog", { name: "Bienvenue" });
  await expect(d).toBeVisible();
  const a = await new AxeBuilder({ page }).include("[data-overlay]").withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(a.violations.map((v) => v.id)).toEqual([]);
  await d.getByLabel("Ton prénom ou surnom").fill("Sam");
  await d.getByText("Clair", { exact: true }).click();
  await d.getByRole("button", { name: "C'est parti" }).click();
  await expect(d).toBeHidden();
  await expect(page.getByRole("heading", { level: 1 }).filter({ hasText: "Sam" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "clair");
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 }).filter({ hasText: "Sam" })).toBeVisible();
  await expect(page.getByRole("dialog", { name: "Bienvenue" })).toHaveCount(0);
});

test("passer l'accueil le ferme aussi", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("dialog", { name: "Bienvenue" }).getByRole("button", { name: "Passer" }).click();
  await expect(page.getByRole("dialog", { name: "Bienvenue" })).toBeHidden();
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("dialog", { name: "Bienvenue" })).toHaveCount(0);
});

test("« Passer » garde le thème déjà choisi", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => localStorage.setItem("bml:accueil", "1"));
  await page.goto("#/reglages");
  await page.getByText("Clair", { exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "clair");
  await page.evaluate(() => localStorage.removeItem("bml:accueil"));
  await page.reload();
  const d = page.getByRole("dialog", { name: "Bienvenue" });
  await expect(d.getByRole("radio", { name: "Clair" })).toBeChecked(); // part du thème actuel
  await d.getByRole("button", { name: "Passer" }).click();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "clair");
});

test("un ancien utilisateur (avec des données) n'est pas accueilli", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("dialog", { name: "Bienvenue" }).getByRole("button", { name: "Passer" }).click();
  await page.goto("#/productivity/taches");
  await page.getByRole("button", { name: "+ Tâche" }).click();
  await page.getByRole("form", { name: "Nouvelle tâche" }).getByLabel("Tâche").fill("Déjà là");
  await page.getByRole("button", { name: "Ajouter" }).click();
  // comme avant la mise à jour : ni marque d'accueil, ni réglage « accueil »
  await page.evaluate(() => new Promise<void>((r) => {
    localStorage.removeItem("bml:accueil");
    const o = indexedDB.open("basically-mylife");
    o.onsuccess = () => { const tx = o.result.transaction("hub_settings", "readwrite"); tx.objectStore("hub_settings").delete("pref.accueil"); tx.oncomplete = () => r(); };
  }));
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.waitForTimeout(800);
  await expect(page.getByRole("dialog", { name: "Bienvenue" })).toHaveCount(0);
});
