import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

async function candidature(page: Page, company: string, position: string, contact = "") {
  await page.goto("#/career/suivi");
  await page.getByRole("button", { name: "+ Saisie manuelle" }).click();
  const d = page.getByRole("complementary", { name: "Nouvelle candidature" });
  await d.getByLabel("Entreprise *").fill(company);
  await d.getByLabel("Poste *").fill(position);
  if (contact) await d.getByLabel("Contact", { exact: true }).fill(contact);
  await d.getByLabel("Date d'envoi").fill(new Date().toLocaleDateString("sv-SE"));
  await d.getByLabel("Statut").selectOption("postule");
  await d.getByRole("button", { name: "Ajouter" }).click();
  await expect(d).toBeHidden();
}

test("statistiques : entonnoir, objectif de la semaine et fil d'activité", async ({ page }) => {
  await candidature(page, "Acme", "Développeur");
  await candidature(page, "Globex", "Admin réseau");
  await page.goto("#/career/stats");
  const funnel = page.getByRole("region", { name: "Entonnoir" });
  await expect(funnel.getByRole("listitem").filter({ hasText: "Envoyées" })).toContainText("2");
  await page.getByLabel("Objectif par semaine").fill("5");
  await expect(page.getByText("Encore 3 à envoyer")).toBeVisible();
  await expect(page.getByRole("progressbar", { name: "Progression de l'objectif" })).toHaveAttribute("aria-valuenow", "2");
  await expect(page.getByRole("region", { name: "Fil d'activité" })).toContainText("Acme");
});

test("contacts et fiche entreprise liée aux candidatures", async ({ page }) => {
  await candidature(page, "Initech", "Technicien support");
  await page.goto("#/career/reseau");
  await page.getByRole("button", { name: "+ Contact" }).click();
  const f = page.getByRole("form", { name: "Nouveau contact" });
  await f.getByLabel("Nom").fill("Camille Martin");
  await f.getByLabel("Entreprise").fill("Initech");
  await f.getByLabel("Recontacter le").fill(new Date().toLocaleDateString("sv-SE"));
  await f.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("1 contact à recontacter (date passée ou aujourd'hui).")).toBeVisible();
  await page.getByRole("button", { name: "Échange fait aujourd'hui avec Camille Martin" }).click();
  await expect(page.getByText(/à recontacter \(/)).toBeHidden();

  // l'entreprise de la candidature est proposée sans fiche
  await page.getByRole("button", { name: "+ Initech" }).click();
  const fiche = page.getByRole("region", { name: "Fiche Initech" });
  await expect(fiche).toContainText("Technicien support");
  await expect(fiche).toContainText("Camille Martin");
  await fiche.getByRole("radio", { name: "4 sur 5" }).click();
  await fiche.getByLabel("Notes sur Initech").fill("- **ITSM** maison");
  await fiche.getByRole("button", { name: "Aperçu" }).click();
  await expect(fiche.locator("strong")).toHaveText("ITSM");
});

test("écoles et modèles remplis pour une candidature", async ({ page }) => {
  await candidature(page, "Umbrella", "Développeur web", "Mme Durand (RH)");
  await page.goto("#/career/ecoles");
  const f = page.getByRole("form", { name: "Nouvelle école" });
  await f.getByLabel("École").fill("École du numérique");
  await f.getByLabel("Formation").fill("Bachelor dev");
  const d = new Date(Date.now() + 5 * 86_400_000).toLocaleDateString("sv-SE");
  await f.getByLabel("Date limite").fill(d);
  await f.getByRole("button", { name: "+ École" }).click();
  await expect(page.getByText("J-5")).toBeVisible();
  await expect(page.getByText(/Dossier à finir dans les 15 jours/)).toBeVisible();

  await page.goto("#/career/modeles");
  await page.getByLabel("Candidature à utiliser").selectOption({ label: "Umbrella · Développeur web" });
  await expect(page.getByLabel("Texte rempli")).toContainText("Bonjour Mme Durand,");
  await expect(page.getByLabel("Texte rempli")).toContainText("Umbrella");
  // modifier le modèle proposé, puis le rétablir
  await page.getByRole("textbox", { name: /^Texte/ }).fill("Bonjour {contact},\nPetit rappel pour {poste}.");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByLabel("Texte rempli")).toContainText("Petit rappel pour Développeur web.");
  await page.getByRole("button", { name: "Rétablir la version proposée" }).click();
  await expect(page.getByLabel("Texte rempli")).toContainText("Je me permets de revenir vers vous");
});

test("accessibilité de la page Carrière", async ({ page }) => {
  await candidature(page, "Acme", "Développeur");
  for (const tab of ["suivi", "stats", "reseau", "ecoles", "modeles"]) {
    await page.goto(`#/career/${tab}`);
    await page.waitForTimeout(300);
    const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
    expect(r.violations.map((v) => `${tab}: ${v.id} ${v.nodes[0]?.target}`)).toEqual([]);
  }
});
