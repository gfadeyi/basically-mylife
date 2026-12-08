import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { readFileSync } from "node:fs";

// CV fictif au format exporté par Mon CV
const MODELE = {
  format: "basically-mylife/cv-modele", version: 1, designId: "DAExemple1", nom: "CAMILLE EXEMPLE", coordonnees: "[Coordonnées]",
  contexte: "Étudiante en BTS SIO, alternance 1 semaine école / 2 semaines entreprise.",
  titre: "Alternante Technicienne Support IT", accroche: "Étudiante en BTS SIO, je recherche une alternance.",
  competences: ["Support : tickets", "Systèmes : Windows, Active Directory"],
  sections: [{ id: "experiences", titre: "EXPÉRIENCES", lignes: ["Hôtesse d'accueil | Boutique Exemple"] }],
  profils: { dev: { titre: "Alternante Développeuse Web", accroche: "Accroche dev.", competences: ["Dev : PHP", "Outils : Git"] } },
};
const fichier = (nom: string, contenu: string) => ({ name: nom, mimeType: "application/json", buffer: Buffer.from(contenu) });

test("Mon CV : import, modification, export ; le prompt de l'IA vient du CV du compte", async ({ page, context, browserName }) => {
  if (browserName === "chromium") await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  // sans CV modèle : la fiche d'une candidature renvoie vers Mon CV
  await page.goto("#/career/suivi");
  await page.getByRole("button", { name: "+ Saisie manuelle" }).click();
  const d = page.getByRole("complementary", { name: "Nouvelle candidature" });
  await d.getByLabel("Entreprise *").fill("Globex");
  await d.getByLabel("Poste *").fill("Technicien support");
  await d.getByLabel("Notes").fill("Offre : technicien support N1, Windows, Active Directory, GLPI, accueil des utilisateurs.");
  await d.getByRole("button", { name: "Ajouter" }).click();
  await expect(d).toBeHidden();
  await page.getByRole("button", { name: "Globex" }).first().click();
  await expect(page.getByText("Pas encore de CV modèle")).toBeVisible();
  await page.getByRole("link", { name: "renseigne-le dans Mon CV" }).click();

  const zone = page.getByRole("region", { name: "Mon CV modèle" });
  const input = zone.locator('input[type="file"]');
  await input.setInputFiles(fichier("faux.json", "pas du json"));
  await expect(zone.getByRole("alert")).toContainText("Fichier illisible");
  await input.setInputFiles(fichier("vide.json", JSON.stringify({ ...MODELE, nom: "" })));
  await expect(zone.getByRole("alert")).toContainText("À corriger dans le fichier : nom");
  // fichier exporté par Mon CV : repris tel quel, mais toujours relu dans l'aperçu avant d'enregistrer
  await input.setInputFiles(fichier("cv-modele.json", JSON.stringify(MODELE)));
  const apercu = page.getByRole("region", { name: "Aperçu de l'import" });
  await expect(apercu.getByLabel("Nom (tel qu'écrit sur le CV)")).toHaveValue("CAMILLE EXEMPLE");
  await apercu.getByRole("button", { name: "Enregistrer ce CV" }).click();
  await expect(zone.getByRole("status")).toHaveText("CV modèle importé depuis cv-modele.json.");
  await expect(zone.getByLabel("Nom (tel qu'écrit sur le CV)")).toHaveValue("CAMILLE EXEMPLE");
  await expect(zone).toContainText("1 angle(s) de candidature importé(s) sont conservés.");

  // modification par le formulaire (lien Canva collé -> identifiant), l'angle importé est gardé
  await zone.getByLabel("Titre").fill("Alternante Technicienne Support IT N1");
  await zone.getByLabel(/Lien ou identifiant du CV Canva/).fill("https://www.canva.com/design/DAAutre22/edit");
  await zone.getByRole("button", { name: "Enregistrer" }).click();
  await expect(zone.getByRole("status")).toHaveText("CV modèle enregistré.");
  await page.reload();
  await expect(page.getByRole("region", { name: "Mon CV modèle" }).getByLabel("Titre")).toHaveValue("Alternante Technicienne Support IT N1");

  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Exporter" }).click()]);
  const exporte = JSON.parse(readFileSync((await dl.path())!, "utf8"));
  expect(exporte).toMatchObject({ format: "basically-mylife/cv-modele", designId: "DAAutre22", titre: "Alternante Technicienne Support IT N1", profils: MODELE.profils });

  const a = await new AxeBuilder({ page }).include("main").withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(a.violations.map((v) => v.id)).toEqual([]);

  // le prompt du mode secours est construit sur ce CV (et sur rien d'autre)
  await page.goto("#/career/suivi");
  await page.getByRole("button", { name: "Globex" }).first().click();
  const cv = page.getByRole("region", { name: "CV adapté" });
  await cv.getByText("Sans API : passer par une IA dans ton navigateur").click();
  await cv.getByRole("button", { name: /Copier le prompt/ }).click();
  await expect(cv.getByRole("status")).toContainText("Prompt copié");
  if (browserName === "chromium") {
    const prompt = await page.evaluate(() => navigator.clipboard.readText());
    for (const t of ["Alternante Technicienne Support IT N1", MODELE.contexte, "Hôtesse d'accueil | Boutique Exemple", "Alternante Développeuse Web", "technicien support N1"]) expect(prompt).toContain(t);
  }
});
