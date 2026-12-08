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
  for (const tab of ["suivi", "stats", "reseau", "ecoles", "modeles", "entretiens", "parcours"]) {
    await page.goto(`#/career/${tab}`);
    await page.waitForTimeout(300);
    const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
    expect(r.violations.map((v) => `${tab}: ${v.id} ${v.nodes[0]?.target}`)).toEqual([]);
  }
});

test("entretiens : fiche, prompt à copier, débrief et banque STAR avec entraînement", async ({ page, context, browserName }) => {
  if (browserName === "chromium") await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await candidature(page, "Globex", "Administrateur réseau");
  await page.goto("#/career/parcours");
  await page.getByLabel("Nom", { exact: true }).fill("Cisco IOS");
  await page.getByRole("button", { name: "+ Ajouter" }).click();

  await page.goto("#/career/entretiens");
  await page.getByRole("button", { name: "+ Réponse" }).click();
  const f = page.getByRole("form", { name: "Nouvelle réponse" });
  await f.getByLabel("Question").fill("Une panne difficile ?");
  await f.getByLabel("Situation").fill("Stage, réseau coupé.");
  await f.getByLabel("Action").fill("J'ai isolé le switch.");
  await f.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("À compléter : Tâche, Résultat")).toBeVisible();

  await page.getByLabel("Préparer une autre candidature").selectOption({ label: "Globex · Administrateur réseau" });
  const hier = new Date(Date.now() - 86_400_000);
  await page.getByLabel("Date et heure").fill(`${hier.toLocaleDateString("sv-SE")}T08:00`);
  await page.getByRole("button", { name: "Enregistrer la fiche" }).click();
  await expect(page.getByText("À débriefer")).toBeVisible();

  await page.getByRole("button", { name: "Copier le prompt" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Copié." })).toBeVisible();
  const prompt = await page.evaluate(() => navigator.clipboard.readText());
  expect(prompt).toContain("Administrateur réseau chez Globex");
  expect(prompt).toContain("- Cisco IOS");
  expect(prompt).toContain("Une panne difficile ? → Stage, réseau coupé. J'ai isolé le switch.");

  const d = page.getByRole("region", { name: "Débrief" });
  await d.getByRole("radio", { name: "4 sur 5" }).click();
  await d.getByLabel("À améliorer la prochaine fois").fill("Mieux expliquer le VLAN");
  await d.getByRole("button", { name: "Enregistrer le débrief" }).click();
  await expect(d.getByRole("status")).toHaveText("Débrief enregistré.");
  await expect(page.getByText("À débriefer")).toBeHidden();
  // la fiche d'entretien garde le débrief si on la réenregistre
  await page.getByLabel("Questions préparées").fill("Taille de l'équipe ?");
  await page.getByRole("button", { name: "Enregistrer la fiche" }).click();
  await page.reload();
  await page.getByLabel("Préparer une autre candidature").selectOption({ label: "Globex · Administrateur réseau" });
  await expect(page.getByRole("region", { name: "Débrief" }).getByLabel("À améliorer la prochaine fois")).toHaveValue("Mieux expliquer le VLAN");

  // une saisie non enregistrée dans la fiche survit à l'enregistrement du débrief ; « Effacer » garde le débrief
  await page.getByLabel("Notes après l'entretien").fill("Vu le responsable infra");
  await page.getByRole("region", { name: "Débrief" }).getByLabel("Suite annoncée").fill("Réponse vendredi");
  await page.getByRole("region", { name: "Débrief" }).getByRole("button", { name: "Enregistrer le débrief" }).click();
  await expect(page.getByLabel("Notes après l'entretien")).toHaveValue("Vu le responsable infra");
  await page.getByRole("region", { name: "Fiche d'entretien" }).getByRole("button", { name: "Effacer" }).click();
  await expect(page.getByRole("region", { name: "Débrief" }).getByLabel("Suite annoncée")).toHaveValue("Réponse vendredi");
  await page.getByLabel("Préparer une autre candidature").selectOption({ label: "Choisir…" });
  await expect(page.getByText("Choisis une candidature pour la préparer.")).toBeVisible();

  await page.getByRole("button", { name: "S'entraîner" }).click();
  const t = page.getByRole("region", { name: "Entraînement" });
  await expect(t).toContainText("Une panne difficile ?");
  await t.getByRole("button", { name: "Voir ma réponse" }).click();
  await expect(t).toContainText("J'ai isolé le switch.");
  await t.getByRole("button", { name: "Question suivante" }).click();
  await expect(t).toContainText("Tour terminé.");
});

test("parcours : frise, certification à renouveler et portfolio", async ({ page }) => {
  await page.goto("#/career/parcours");
  await page.getByRole("button", { name: "+ Étape" }).click();
  const e = page.getByRole("form", { name: "Nouvelle étape" });
  await e.getByLabel("Intitulé").fill("Bachelor informatique");
  await e.getByLabel("Début").fill("2025-09-01");
  await e.getByRole("button", { name: "Ajouter" }).click();
  await expect(page.getByText(/sept\. 2025 – aujourd'hui · Formation/)).toBeVisible();

  const c = page.getByRole("form", { name: "Nouvelle compétence ou certification" });
  await c.getByLabel("Type").selectOption("certification");
  await c.getByLabel("Nom", { exact: true }).fill("CCNA");
  await c.getByLabel("Expire le").fill(new Date(Date.now() + 20 * 86_400_000).toLocaleDateString("sv-SE"));
  await c.getByRole("button", { name: "+ Ajouter" }).click();
  await expect(page.getByText(/À renouveler : CCNA/)).toBeVisible();

  await page.getByRole("button", { name: "+ Projet" }).click();
  const p = page.getByRole("form", { name: "Nouveau projet" });
  await p.getByLabel("Titre").fill("Supervision Zabbix");
  await p.getByLabel("Technos (séparées par des virgules)").fill("Zabbix, Docker, Zabbix");
  await p.getByLabel("Lien du code").fill("javascript:alert(1)");
  await p.getByLabel("Lien de démo").fill("https://demo.example");
  await p.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.locator(".badge", { hasText: "Zabbix" })).toHaveCount(1);
  await expect(page.getByRole("link", { name: "Voir" })).toHaveAttribute("href", "https://demo.example");
  await expect(page.getByRole("link", { name: "Code" })).toHaveCount(0);
});
