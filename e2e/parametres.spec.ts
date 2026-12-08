import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { json, seConnecter, supabaseSimule } from "./supabase-simule";

const lignes = (page: import("@playwright/test").Page) => page.evaluate(() => new Promise<string[]>((r) => {
  const o = indexedDB.open("basically-mylife");
  o.onsuccess = () => { const q = o.result.transaction("hub_settings").objectStore("hub_settings").getAllKeys(); q.onsuccess = () => r((q.result as string[]).sort()); };
}));

test("accès : engrenage, Ctrl + , et palette ; anciennes adresses vers leur section", async ({ page }) => {
  await page.goto("#/");
  await page.getByRole("link", { name: /^Paramètres/ }).click();
  await expect(page).toHaveURL(/#\/parametres$/);
  await expect(page.getByRole("navigation", { name: "Sections des paramètres" })).toBeVisible();
  await expect(page.getByRole("link", { name: /^Paramètres/ })).toHaveAttribute("aria-current", "page");

  await page.goto("#/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.keyboard.press("Control+Comma");
  await expect(page).toHaveURL(/#\/parametres$/);

  await page.keyboard.press("Control+k");
  await page.getByRole("combobox").fill("parametres donnees");
  await page.getByRole("option", { name: /Paramètres : Données/ }).click();
  await expect(page).toHaveURL(/#\/parametres\/donnees$/);
  await expect(page.getByRole("region", { name: "Corbeille" })).toBeInViewport();

  // menu de côté puis retour par la palette : la route suit le menu, la palette ramène bien à Compte
  await page.keyboard.press("Control+k");
  await page.getByRole("combobox").fill("parametres compte");
  await page.getByRole("option", { name: /Paramètres : Compte/ }).click();
  await expect(page.getByRole("region", { name: "Compte" })).toBeInViewport();
  await page.getByRole("navigation", { name: "Sections des paramètres" }).getByRole("link", { name: /^Données/ }).click();
  await expect(page).toHaveURL(/#\/parametres\/donnees$/);
  await expect(page.getByRole("region", { name: "Corbeille" })).toBeInViewport();
  await page.keyboard.press("Control+k");
  await page.getByRole("combobox").fill("parametres compte");
  await page.getByRole("option", { name: /Paramètres : Compte/ }).click();
  await expect(page.getByRole("region", { name: "Compte" })).toBeInViewport();

  // Ctrl + , ne quitte pas un champ en cours de saisie
  await page.getByLabel("Prénom ou surnom (affiché dans le bonjour)").focus();
  await page.goto("#/productivity/taches");
  await page.getByRole("button", { name: "+ Tâche" }).click();
  await page.getByRole("form", { name: "Nouvelle tâche" }).getByLabel("Tâche").focus();
  await page.keyboard.press("Control+Comma");
  await expect(page).toHaveURL(/#\/productivity\/taches$/);

  await page.goto("#/profil"); // ancienne page Mon profil : section Compte
  await expect(page.getByRole("region", { name: "Compte" })).toBeInViewport();
  await page.goto("#/reglages");
  await expect(page.getByRole("heading", { name: "Apparence", level: 2 })).toBeInViewport();
});

test("apparence : densité compacte et grand texte appliqués, gardés au rechargement, synchronisés", async ({ page }) => {
  await page.goto("#/parametres/apparence");
  await page.getByText("Compacte", { exact: true }).click();
  await page.getByText("Grand", { exact: true }).click();
  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-densite", "compact");
  await expect(html).toHaveAttribute("data-texte", "grand");
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize)).toBe("18px");
  await page.reload();
  await expect(html).toHaveAttribute("data-densite", "compact");
  await expect(html).toHaveAttribute("data-texte", "grand");
  expect(await lignes(page)).toEqual(expect.arrayContaining(["pref.densite", "pref.texte"])); // une ligne synchronisée par réglage

  // à propos : réinitialiser (en deux temps) ramène les valeurs par défaut, prénom gardé
  await page.goto("#/parametres/apropos");
  await page.getByRole("button", { name: "Réinitialiser…" }).click();
  await page.getByRole("button", { name: "Confirmer la réinitialisation" }).click();
  await expect(page.getByText("Préférences réinitialisées.")).toBeVisible();
  await expect(html).toHaveAttribute("data-densite", "confort");
  await expect(html).toHaveAttribute("data-texte", "normal");
});

test("modules : ordre des modules dans la navigation, tuile masquée de l'accueil", async ({ page, isMobile }) => {
  await page.goto("#/parametres/modules");
  const mods = page.getByRole("region", { name: "Modules affichés" });
  await mods.getByRole("button", { name: "Monter Sport" }).click();
  const nav = isMobile ? page.getByRole("navigation", { name: "Navigation principale" }) : page.getByRole("navigation", { name: "Modules" });
  const ordre = () => nav.getByRole("link").allInnerTexts();
  await expect.poll(async () => { const o = await ordre(); return o.indexOf("Sport") < o.indexOf("École"); }).toBe(true);

  const tuiles = page.getByRole("region", { name: "Tuiles de l'accueil" });
  const nom = (await tuiles.getByRole("listitem").first().innerText()).split("\n")[0].trim(); // « Titre · Module »
  const titre = nom.split(" · ")[0];
  const premiere = tuiles.getByRole("checkbox", { name: nom, exact: true }); // masquée, elle passe en fin de liste
  await premiere.click(); // case pilotée par les réglages enregistrés : on clique puis on attend
  await expect(premiere).not.toBeChecked();
  await page.goto("#/");
  await expect(page.locator("main section[aria-label]").first()).toBeVisible();
  await expect(page.locator(`main section[aria-label^="${titre}"]`)).toHaveCount(0);
  await page.goto("#/parametres/modules");
  await page.getByRole("button", { name: "Disposition d'origine" }).click();
  await expect(tuiles.getByRole("checkbox").last()).toBeChecked();
});

test("application (web) : à jour, puis nouvelle version en ligne proposée au rechargement", async ({ page }) => {
  await page.goto("#/parametres/application");
  const carte = page.getByRole("region", { name: "Mise à jour" });
  await expect(carte.getByRole("heading")).toHaveText(/^Version web du /);
  await carte.getByRole("button", { name: "Rechercher une mise à jour" }).click();
  await expect(carte.getByRole("status")).toHaveText(/^À jour \(vérifié à \d\d:\d\d\)\.$/);

  await page.route("**/index.html", (r) => r.fulfill({ status: 200, contentType: "text/html", body: '<script type="module" crossorigin src="./assets/index-Nouveau1.js"></script>' }));
  await carte.getByRole("button", { name: "Rechercher une mise à jour" }).click();
  await expect(carte.getByRole("status")).toHaveText("Une nouvelle version est en ligne.");
  await expect(carte.getByRole("button", { name: "Recharger" })).toBeVisible();
  await expect(page.getByRole("status", { name: "Mise à jour disponible" })).toContainText("Nouvelle version en ligne");
  await expect(page.getByRole("navigation", { name: "Sections des paramètres" })).toContainText("Nouvelle version");

  await page.route("**/index.html", (r) => r.abort());
  await carte.getByRole("button", { name: "Rechercher une mise à jour" }).click();
  await expect(carte.getByRole("alert")).toBeVisible(); // erreur dite, la nouvelle version reste proposée
  await expect(carte.getByRole("button", { name: "Recharger" })).toBeVisible();
});

test("clés : PRIM enregistrée sur l'appareil sans jamais être affichée, puis retirée", async ({ page }) => {
  const cle = "cle-prim-de-test-0123456789";
  await page.goto("#/parametres/cles");
  const c = page.getByRole("region", { name: "Clé PRIM" });
  await expect(c).toContainText("Aucune clé sur cet appareil.");
  await c.getByLabel("Clé PRIM").fill(cle);
  await expect(c.getByLabel("Clé PRIM")).toHaveAttribute("type", "password");
  await c.getByRole("button", { name: "Enregistrer" }).click();
  await expect(c).toContainText("Enregistrée sur cet appareil.");
  await expect(c.getByLabel("Nouvelle clé PRIM")).toHaveValue("");
  expect(await page.evaluate(() => localStorage.getItem("infos.prim.cle"))).toBe(cle);
  expect(await page.content()).not.toContain(cle);
  await c.getByRole("button", { name: "Retirer" }).click();
  await expect(c).toContainText("Aucune clé sur cet appareil.");
  expect(await page.evaluate(() => localStorage.getItem("infos.prim.cle"))).toBeNull();
  await expect(page.getByRole("region", { name: "Gemini" })).toContainText("Connecte-toi pour vérifier");
});

test("compte connecté : synchro, état de Gemini côté serveur, déconnexion", async ({ page }) => {
  await supabaseSimule(page, () => ({ status: 200, body: { ok: true } }));
  let demande: unknown = null;
  await page.route("**/functions/v1/cv-adapt", (r) => { demande = r.request().postDataJSON(); return r.fulfill(json({ gemini: true, modele: "modele-test" })); });
  await seConnecter(page);
  await expect(page.getByText("sam@exemple.test")).toBeVisible();
  await page.getByRole("button", { name: "Fermer" }).click();
  await page.goto("#/parametres/compte");
  const compte = page.getByRole("region", { name: "Compte" });
  await expect(compte).toContainText("sam@exemple.test");
  await compte.getByRole("button", { name: "Synchroniser maintenant" }).click();
  await expect(compte.getByRole("status")).toHaveText("Synchronisé.");
  await expect(page.getByRole("region", { name: "Gemini" }).getByRole("status")).toHaveText("Clé configurée sur le serveur (modèle modele-test).");
  expect(demande).toEqual({ action: "etat" });
  await compte.getByRole("button", { name: "Se déconnecter" }).click();
  await expect(compte.getByRole("button", { name: "Se connecter" })).toBeVisible();
});

test("accessibilité : Paramètres en sombre et en clair, téléphone compris", async ({ page }) => {
  for (const theme of ["Sombre", "Clair"]) {
    await page.goto("#/parametres/apparence");
    await page.getByText(theme, { exact: true }).click();
    await page.goto("#/parametres");
    await page.waitForTimeout(500); // section active repérée, transitions de couleur lancées
    await page.waitForFunction(() => document.getAnimations().every((x) => x.playState !== "running"));
    const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
    expect(r.violations.map((v) => `${theme}: ${v.id} ${v.nodes[0]?.target} ${v.nodes[0]?.failureSummary}`)).toEqual([]);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true); // pas de débordement horizontal
});
