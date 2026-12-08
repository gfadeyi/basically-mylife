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
