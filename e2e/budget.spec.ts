import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("budget : opérations, bilan, enveloppe dépassée, modification, mois suivant", async ({ page }) => {
  await page.goto("#/productivity/budget");
  const add = async (sens: "Dépense" | "Revenu", montant: string, label: string, cat?: string) => {
    await page.getByRole("button", { name: "+ Opération" }).click();
    const f = page.getByRole("form", { name: "Nouvelle opération" });
    await f.getByText(sens, { exact: true }).click();
    await f.getByLabel("Montant (€)").fill(montant);
    await f.getByLabel("Libellé").fill(label);
    if (cat) await f.getByLabel("Catégorie").selectOption({ label: cat });
    await f.getByRole("button", { name: "Ajouter" }).click();
  };
  await add("Revenu", "1 200", "Salaire alternance");
  await add("Dépense", "45,50", "Supermarché", "🛒 Courses");
  await add("Dépense", "20", "Marché", "🛒 Courses");

  // montant illisible : message, rien d'enregistré
  await page.getByRole("button", { name: "+ Opération" }).click();
  await page.getByLabel("Montant (€)").fill("douze");
  await page.getByRole("button", { name: "Ajouter" }).click();
  await expect(page.getByRole("form", { name: "Nouvelle opération" }).getByRole("alert")).toContainText("Montant invalide");
  await page.getByRole("button", { name: "Annuler" }).click();

  const bilan = page.locator("dl").first();
  await expect(bilan).toContainText(/Revenus\s*1\s200,00\s€/);
  await expect(bilan).toContainText(/Dépenses\s*65,50\s€/);
  await expect(bilan).toContainText(/Solde\s*1\s134,50\s€/);

  await page.getByRole("button", { name: "Modifier les plafonds" }).click();
  const p = page.getByRole("textbox", { name: "Plafond Courses (€ par mois)" });
  await p.fill("60");
  await p.blur();
  // une faute de frappe ne supprime pas le plafond
  const p2 = page.getByRole("textbox", { name: "Plafond Courses (€ par mois)" });
  await p2.fill("6O");
  await p2.blur();
  await expect(page.getByText("Montant illisible, plafond inchangé.")).toBeVisible();
  await page.getByRole("button", { name: "Terminé" }).click();
  await expect(page.getByRole("progressbar", { name: "Enveloppe Courses" })).toHaveAttribute("aria-valuetext", /Dépassée de 5,50/);

  // modifier une opération corrige le bilan et l'enveloppe
  await page.getByRole("region", { name: "Opérations du mois" }).getByRole("button", { name: /Marché/ }).first().click();
  const e = page.getByRole("form", { name: "Modifier l'opération" });
  await e.getByLabel("Montant (€)").fill("10");
  await e.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByRole("progressbar", { name: "Enveloppe Courses" })).toHaveAttribute("aria-valuetext", /Reste 4,50/);

  await page.reload();
  await expect(page.locator("dl").first()).toContainText(/Dépenses\s*55,50\s€/);
  await page.getByRole("button", { name: "Mois suivant" }).click();
  await expect(page.locator("dl").first()).toContainText(/Dépenses\s*0,00\s€/);
  // une opération ajoutée en regardant un autre mois est datée de ce mois-là
  await page.getByRole("button", { name: "+ Opération" }).click();
  await page.getByLabel("Montant (€)").fill("9");
  await page.getByRole("button", { name: "Ajouter" }).click();
  await expect(page.locator("dl").first()).toContainText(/Dépenses\s*9,00\s€/);
  await page.getByRole("button", { name: "Mois précédent" }).click();
  await expect(page.getByRole("progressbar", { name: "Enveloppe Courses" })).toHaveAttribute("aria-valuetext", /Reste 4,50/);

  // export CSV
  const dl = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exporter (CSV)" }).click();
  expect((await dl).suggestedFilename()).toMatch(/^budget-\d{4}-\d{2}-\d{2}\.csv$/);
});

test("accessibilité : budget", async ({ page }) => {
  await page.goto("#/productivity/budget");
  await page.getByRole("button", { name: "+ Opération" }).click();
  await page.getByRole("button", { name: "Modifier les plafonds" }).click();
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" ")}`)).toEqual([]);
});
