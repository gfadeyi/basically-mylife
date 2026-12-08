import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("un écran qui plante : écran d'erreur, navigation intacte, erreur au journal", async ({ page, context, browserName }) => {
  if (browserName === "chromium") await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("#/__plantage");
  const alerte = page.getByRole("alert").filter({ hasText: "Cet écran a rencontré un problème" });
  await expect(alerte).toBeVisible();
  await expect(alerte).toContainText("Plantage volontaire");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible(); // en-tête et navigation toujours là
  const a = await new AxeBuilder({ page }).include("main").withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(a.violations.map((v) => v.id)).toEqual([]);

  // changer d'écran repart d'un écran neuf
  await alerte.getByRole("link", { name: "Retour à l'accueil" }).click();
  await expect(alerte).toBeHidden();

  // erreurs hors écran (asynchrone, promesse oubliée) : journalisées aussi
  await page.evaluate(() => { setTimeout(() => { throw new Error("Erreur asynchrone de test"); }); void Promise.reject(new Error("Promesse oubliée de test")); });

  await page.goto("#/donnees");
  const j = page.getByRole("region", { name: "Journal des erreurs" });
  await expect(j.getByRole("listitem")).toHaveCount(3);
  await expect(j).toContainText("Plantage volontaire");
  await expect(j).toContainText("#/__plantage");
  await expect(j).toContainText("Erreur asynchrone de test");
  await expect(j).toContainText("promesse");
  await j.getByRole("button", { name: "Copier le journal" }).click();
  await expect(j.getByRole("status")).toHaveText("Journal copié.");
  if (browserName === "chromium") {
    const texte = await page.evaluate(() => navigator.clipboard.readText());
    expect(texte).toContain("Plantage volontaire");
    expect(texte).toMatch(/^Basically myLife /);
  }
  await j.getByRole("button", { name: "Vider le journal" }).click();
  await expect(j).toContainText("Aucune erreur enregistrée.");
  await page.reload();
  await expect(page.getByRole("region", { name: "Journal des erreurs" })).toContainText("Aucune erreur enregistrée.");
});

test("le journal reste borné à 30 erreurs", async ({ page }) => {
  await page.goto("#/donnees");
  await page.evaluate(() => { for (let i = 0; i < 40; i++) setTimeout(() => { throw new Error(`erreur ${i}`); }, i * 5); });
  await page.waitForTimeout(600);
  await page.reload();
  const j = page.getByRole("region", { name: "Journal des erreurs" });
  await expect(j.getByRole("listitem")).toHaveCount(30);
  await expect(j.getByRole("listitem").first()).toContainText("erreur 39"); // la plus récente en tête
});
