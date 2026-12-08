import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { readFileSync } from "node:fs";

// CV fictifs : un PDF imprimé par le navigateur, un DOCX d'exemple (e2e/fichiers), un texte collé
const PDF_HTML = `<html><body style="font-family:Arial;font-size:13px">
<h1>LÉA EXEMPLE</h1><p>Alternante Développeuse Web | PHP, JavaScript</p><p>Lille • lea@exemple.test • github.com/lea-exemple</p>
<h2>PROFIL</h2><p>Étudiante en Bachelor Informatique, je recherche une alternance de développeuse web.</p>
<h2>COMPÉTENCES</h2><p>Développement : PHP, JavaScript, SQL</p><p>Outils : Git, Figma</p>
<h2>PROJETS</h2><p>Site de réservation | projet annuel | PHP/MySQL</p>
<h2>FORMATION</h2><p>Bachelor Informatique | École Exemple | 2025 – 2028</p></body></html>`;

const fichier = (name: string, mimeType: string, buffer: Buffer) => ({ name, mimeType, buffer });
const cvAdapt = (page: Page, rep: (texte: string) => { status: number; body: unknown }) =>
  page.route("**/functions/v1/cv-adapt", async (r) => {
    const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
    if (r.request().method() === "OPTIONS") return r.fulfill({ status: 204, headers: cors });
    const { status, body } = rep(r.request().postDataJSON().texte);
    return r.fulfill({ status, headers: cors, contentType: "application/json", body: JSON.stringify(body) });
  });

test("Mon CV : import d'un PDF et d'un DOCX sans IA, aperçu, remplacement et restauration", async ({ page, context }) => {
  await cvAdapt(page, () => ({ status: 503, body: { erreur: "Gemini est surchargé" } }));
  const imprimeur = await context.newPage();
  await imprimeur.setContent(PDF_HTML);
  const pdf = await imprimeur.pdf();
  await imprimeur.close();

  await page.goto("#/career/moncv");
  const input = page.locator('input[type="file"]');
  await input.setInputFiles(fichier("cv-lea.pdf", "application/pdf", pdf));
  const apercu = page.getByRole("region", { name: "Aperçu de l'import" });
  await expect(apercu).toContainText("Lu depuis cv-lea.pdf. Sans IA (Gemini est surchargé)");
  await expect(apercu.getByLabel("Nom (tel qu'écrit sur le CV)")).toHaveValue("LÉA EXEMPLE");
  await expect(apercu.getByLabel("Titre")).toHaveValue("Alternante Développeuse Web | PHP, JavaScript");
  await expect(apercu.getByLabel(/Ligne de coordonnées/)).toHaveValue("Lille • lea@exemple.test • github.com/lea-exemple");
  await expect(apercu.getByLabel("Compétences clés (une ligne par paragraphe)")).toHaveValue("Développement : PHP, JavaScript, SQL\nOutils : Git, Figma");
  await expect(apercu.getByLabel(/^Projets/)).toHaveValue("Site de réservation | projet annuel | PHP/MySQL");
  await expect(apercu).toContainText("Aucun champ vide ni douteux.");
  await expect(apercu).not.toContainText("remplace ton CV"); // pas encore de CV : rien à remplacer
  await apercu.getByRole("button", { name: "Enregistrer ce CV" }).click();
  const zone = page.getByRole("region", { name: "Mon CV modèle" });
  await expect(zone.getByRole("status")).toHaveText("CV modèle importé depuis cv-lea.pdf.");

  // DOCX : l'import remplace le CV actuel, qui est sauvegardé
  await input.setInputFiles(fichier("cv-exemple.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", readFileSync("e2e/fichiers/cv-exemple.docx")));
  await expect(apercu).toContainText("L'import remplace ton CV modèle actuel.");
  await expect(apercu.getByLabel("Nom (tel qu'écrit sur le CV)")).toHaveValue("SAM EXEMPLE");
  await expect(apercu.getByLabel(/^Expériences/)).toHaveValue("Technicien stagiaire | Mairie Exemple | 2025\n- Préparer et déployer 40 postes");
  await expect(apercu.getByLabel(/^Centres/)).toHaveValue("Course à pied, électronique");
  // compétences au-delà des limites du CV Canva : refusé tant que ce n'est pas corrigé
  await apercu.getByLabel("Compétences clés (une ligne par paragraphe)").fill(`Systèmes : ${"Linux, ".repeat(20)}`);
  await apercu.getByRole("button", { name: "Remplacer mon CV" }).click();
  await expect(apercu.getByRole("alert")).toContainText("trop longue");
  await apercu.getByLabel("Compétences clés (une ligne par paragraphe)").fill("Systèmes : Linux, Windows Server, PowerShell");
  await apercu.getByRole("button", { name: "Remplacer mon CV" }).click();
  await expect(zone.getByRole("status")).toContainText("CV modèle importé depuis cv-exemple.docx. L'ancien est sauvegardé");
  await expect(zone.getByLabel("Nom (tel qu'écrit sur le CV)")).toHaveValue("SAM EXEMPLE");

  const a = await new AxeBuilder({ page }).include("main").withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(a.violations.map((v) => v.id)).toEqual([]);

  // un second import juste après ne perd pas la sauvegarde du CV d'avant le premier
  await zone.getByText("Coller le texte du CV").click();
  await zone.getByLabel("Texte du CV").fill("NOA EXEMPLE\nTechnicien support\nPROFIL\nJe cherche une alternance.\nCOMPÉTENCES\nSupport : GLPI");
  await zone.getByRole("button", { name: "Analyser le texte" }).click();
  await apercu.getByRole("button", { name: "Remplacer mon CV" }).click();
  await expect(zone.getByLabel("Nom (tel qu'écrit sur le CV)")).toHaveValue("NOA EXEMPLE");

  await zone.getByRole("button", { name: "Restaurer le CV d'avant l'import" }).click();
  await expect(zone.getByLabel("Nom (tel qu'écrit sur le CV)")).toHaveValue("LÉA EXEMPLE");
});

test("Mon CV : l'IA range le texte collé, ce qu'elle invente est retiré et signalé ; annuler ne change rien", async ({ page }) => {
  await cvAdapt(page, (texte) => {
    expect(texte).toContain("NOA EXEMPLE");
    return { status: 200, body: {
      nom: "NOA EXEMPLE", coordonnees: "", titre: "Technicien support",
      accroche: "Je cherche une alternance en support.",
      competences: ["Support : tickets, GLPI", "Cloud : AWS (inventé)"],
      sections: [{ id: "experiences", titre: "EXPÉRIENCES", lignes: ["Vendeur | Magasin Exemple", "- Diriger une équipe de 12 personnes"] }],
    } };
  });
  await page.goto("#/career/moncv");
  await page.getByText("Coller le texte du CV").click();
  await page.getByLabel("Texte du CV").fill("NOA EXEMPLE\nTechnicien support\nJe cherche une alternance\nen support.\nSupport : tickets, GLPI\nEXPÉRIENCES\nVendeur | Magasin Exemple");
  await page.getByRole("button", { name: "Analyser le texte" }).click();
  const apercu = page.getByRole("region", { name: "Aperçu de l'import" });
  await expect(apercu).toContainText("Champs rangés par l'IA puis vérifiés");
  await expect(apercu.getByLabel("Compétences clés (une ligne par paragraphe)")).toHaveValue("Support : tickets, GLPI");
  await expect(apercu.getByLabel("Compétences clés (une ligne par paragraphe)")).toHaveAccessibleDescription(/1 ligne\(s\) retirée\(s\)/);
  await expect(apercu.getByLabel(/^Expériences/)).toHaveValue("Vendeur | Magasin Exemple");
  await expect(apercu).toContainText("2 champ(s) vide(s) ou à revoir");
  await apercu.getByRole("button", { name: "Annuler" }).click();
  await expect(page.getByRole("region", { name: "Mon CV modèle" }).getByLabel("Nom (tel qu'écrit sur le CV)")).toHaveValue("");
});

test("Mon CV : un fichier déposé sur la page est importé", async ({ page }) => {
  await cvAdapt(page, () => ({ status: 503, body: { erreur: "hors service" } }));
  await page.goto("#/career/moncv");
  const zone = page.getByRole("region", { name: "Mon CV modèle" });
  const dt = await page.evaluateHandle(() => {
    const d = new DataTransfer();
    d.items.add(new File(["# ALEX EXEMPLE\nTechnicien réseau\n## Compétences\n- **Réseaux** : VLAN"], "cv.md", { type: "text/markdown" }));
    return d;
  });
  await zone.dispatchEvent("drop", { dataTransfer: dt });
  const apercu = page.getByRole("region", { name: "Aperçu de l'import" });
  await expect(apercu.getByLabel("Nom (tel qu'écrit sur le CV)")).toHaveValue("ALEX EXEMPLE");
  await expect(apercu.getByLabel("Compétences clés (une ligne par paragraphe)")).toHaveValue("Réseaux : VLAN");
  await expect(apercu.getByLabel("Accroche (profil professionnel)")).toHaveAccessibleDescription(/Vide/);
});
