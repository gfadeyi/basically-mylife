import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test.beforeEach(async ({ page }) => {
  await page.goto("#/sport");
});

test("importer un modèle, modifier une séance, faire la séance et appliquer le retour", async ({ page }) => {
  await page.getByRole("button", { name: "Importer ou choisir un modèle" }).click();
  await page.getByRole("button", { name: "Push / Pull / Legs" }).click();
  await expect(page.getByRole("region", { name: "Aperçu" })).toContainText("Développé couché");
  await page.getByRole("button", { name: "Enregistrer et activer" }).click();

  const push = page.locator("article").filter({ has: page.getByRole("combobox", { name: /« Push »/ }) });
  await expect(push.getByRole("textbox", { name: "Nom de la séance" })).toHaveValue("Push");

  // retirer puis réordonner un exercice
  await push.getByRole("button", { name: "Retirer Écarté poulie" }).click();
  await expect(push).not.toContainText("Écarté poulie");
  await push.getByRole("button", { name: "Descendre Développé couché" }).click();
  await expect(push.locator("li").first()).toContainText("Développé haltères assis");

  // déplacer la séance au samedi
  await push.getByRole("combobox", { name: /Déplacer/ }).selectOption({ label: "Samedi" });
  await expect(push.getByRole("combobox", { name: /Déplacer/ })).toHaveValue("5");

  // fixer une charge pour avoir une montée en charge
  await push.getByRole("button", { name: "Modifier Développé couché" }).click();
  await push.getByLabel("Charge (kg)").fill("80");
  await push.getByRole("button", { name: "Enregistrer" }).click();
  await expect(push).toContainText("80 kg");

  await push.getByRole("link", { name: "Lancer" }).click();
  const live = page.getByRole("region", { name: "Séance en cours" });
  await expect(live).toBeVisible();
  await expect(live.getByText("Chauffe").first()).toBeVisible();

  await live.getByRole("button", { name: "Série 1 faite" }).first().click();
  await expect(page.getByRole("timer", { name: "Repos" })).toBeVisible();
  await live.getByRole("button", { name: "Facile" }).first().click();
  await page.getByRole("button", { name: "Passer" }).click();

  await live.getByRole("button", { name: "Terminer" }).click();
  await expect(page.getByRole("heading", { name: /Retour de séance/ })).toBeVisible();
  await expect(page.getByText(/Prochaine fois/).first()).toBeVisible();
  await page.getByRole("button", { name: "Appliquer au programme" }).click();
  await expect(page.getByRole("button", { name: "Charges mises à jour" })).toBeDisabled();

  await page.getByRole("button", { name: "Fermer" }).click();
  await page.getByRole("tab", { name: "Historique" }).click();
  await expect(page.getByRole("tabpanel")).toContainText("Push");
});

test("importer un programme en texte libre avec aperçu", async ({ page }) => {
  await page.getByRole("button", { name: "Importer ou choisir un modèle" }).click();
  await page.getByLabel("Programme à importer").fill("Haut (mardi)\nDéveloppé couché 4x6 @ 70 kg\nA1. Curl barre 3x10\nA2. Barre au front 3x10\n\nBas (vendredi)\nSquat 5x5 100 kg");
  await page.getByRole("button", { name: "Voir l'aperçu" }).click();
  const preview = page.getByRole("region", { name: "Aperçu" });
  await expect(preview).toContainText("Mardi");
  await expect(preview).toContainText("A · Curl barre");
  await expect(preview).toContainText("100 kg");
  await page.getByRole("button", { name: "Enregistrer et activer" }).click();
  await expect(page.getByRole("combobox", { name: "Programme" })).toContainText("Programme importé (actif)");
});

test("accessibilité de la page Sport", async ({ page }) => {
  await page.getByRole("button", { name: "Importer ou choisir un modèle" }).click();
  await page.getByRole("button", { name: "Full body 3 jours" }).click();
  await page.getByRole("button", { name: "Enregistrer et activer" }).click();
  for (const tab of ["programme", "historique", "exercices"]) {
    await page.goto(`#/sport/${tab}`);
    await page.waitForTimeout(200);
    const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
    expect(r.violations.map((v) => `${tab}: ${v.id} ${v.nodes[0]?.target}`)).toEqual([]);
  }
});
