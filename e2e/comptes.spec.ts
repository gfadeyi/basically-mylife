import { test, expect } from "@playwright/test";
import { ID, json, ouvrirPanneau, supabaseSimule } from "./supabase-simule";
import AxeBuilder from "@axe-core/playwright";

test("inscription sur invitation : erreurs claires, puis compte créé et connecté", async ({ page }) => {
  let recu: Record<string, string> | null = null, reponse = { status: 403, body: { erreur: "Code d'invitation inconnu, expiré ou déjà utilisé." } as unknown };
  await supabaseSimule(page, (b) => { recu = b; return reponse; });
  await ouvrirPanneau(page);
  await page.getByRole("button", { name: "J'ai un code d'invitation" }).click();
  const f = page.getByRole("form", { name: "Créer un compte" });
  await f.getByLabel("Code d'invitation").fill("abcd-efg0");
  await f.getByLabel("E-mail").fill("sam@exemple.test");
  await f.getByLabel("Mot de passe").fill("unlongmotdepasse");
  await f.getByRole("button", { name: "Créer mon compte" }).click();
  await expect(page.getByRole("status")).toHaveText(/Code d'invitation invalide/); // vérifié avant tout envoi
  expect(recu).toBeNull();
  await f.getByLabel("Code d'invitation").fill("abcd-efgh");
  await f.getByRole("button", { name: "Créer mon compte" }).click();
  await expect(page.getByRole("status")).toHaveText("Code d'invitation inconnu, expiré ou déjà utilisé."); // message du serveur
  expect(recu).toEqual({ email: "sam@exemple.test", password: "unlongmotdepasse", code: "abcd-efgh" });
  reponse = { status: 200, body: { ok: true } };
  await f.getByRole("button", { name: "Créer mon compte" }).click();
  await expect(page.getByRole("status")).toHaveText("Compte créé, bienvenue !");
  await expect(page.getByText("sam@exemple.test")).toBeVisible();
  const a = await new AxeBuilder({ page }).include("[data-overlay]").withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(a.violations.map((v) => v.id)).toEqual([]);
});

test("autre compte sur le même appareil : données de l'ancien mises de côté, jamais envoyées au nouveau", async ({ page }) => {
  const envoyes: string[] = [];
  await supabaseSimule(page, () => ({ status: 200, body: { ok: true } }));
  await page.route("**/rest/v1/records**", (r) => {
    if (r.request().method() !== "GET") envoyes.push(r.request().postData() ?? "");
    return r.fulfill(r.request().method() === "GET" ? json([]) : { status: 201, headers: { "access-control-allow-origin": "*" }, body: "" });
  });
  // l'appareil porte les données d'un autre compte
  await page.goto("#/productivity/taches");
  await page.evaluate(() => { localStorage.setItem("bml:compte", "22222222-2222-4222-8222-222222222222"); localStorage.setItem("infos.prim.cle", "cle-de-l-ancien"); });
  await page.getByRole("button", { name: "+ Tâche" }).click();
  await page.getByRole("form", { name: "Nouvelle tâche" }).getByLabel("Tâche").fill("Tâche de l'ancien compte");
  await page.getByRole("button", { name: "Ajouter" }).click();
  await expect(page.getByText("Tâche de l'ancien compte")).toBeVisible();

  await ouvrirPanneau(page);
  const f = page.getByRole("form", { name: "Connexion" });
  await f.getByLabel("E-mail").fill("sam@exemple.test");
  await f.getByLabel("Mot de passe").fill("unlongmotdepasse");
  await f.getByRole("button", { name: "Se connecter" }).click();
  await page.waitForEvent("load"); // rechargée après le changement de compte
  await expect.poll(() => page.evaluate(() => localStorage.getItem("bml:compte"))).toBe(ID);
  expect(await page.evaluate(() => localStorage.getItem("infos.prim.cle"))).toBeNull();
  // nouveau compte sans réglages : l'accueil s'affiche (preuve que les réglages de l'ancien ont été vidés)
  await page.getByRole("dialog", { name: "Bienvenue" }).getByRole("button", { name: "Passer" }).click();
  await page.goto("#/productivity/taches");
  await expect(page.getByRole("button", { name: "+ Tâche" })).toBeVisible();
  await expect(page.getByText("Tâche de l'ancien compte")).toHaveCount(0);
  await page.waitForTimeout(1500);
  expect(envoyes.join("")).not.toContain("Tâche de l'ancien compte");
  // la sauvegarde de l'ancien compte existe sur l'appareil, mais n'apparaît pas pour le nouveau
  await page.goto("#/donnees");
  const s = page.getByRole("region", { name: "Sauvegardes automatiques" });
  await expect(s).toBeVisible();
  await expect(s.getByRole("button", { name: "Récupérer" })).toHaveCount(0);
  const toutes = await page.evaluate(() => new Promise<{ compte?: string }[]>((r) => {
    const o = indexedDB.open("basically-mylife-sauvegardes");
    o.onsuccess = () => { const q = o.result.transaction("snapshots").objectStore("snapshots").getAll(); q.onsuccess = () => r(q.result); };
  }));
  expect(toutes.map((x) => x.compte)).toContain("22222222-2222-4222-8222-222222222222");
});

test("appareil mis à jour sans marque : l'ancien compte se déduit des curseurs de synchro", async ({ page }) => {
  await supabaseSimule(page, () => ({ status: 200, body: { ok: true } }));
  await page.goto("#/productivity/taches");
  await page.evaluate(() => { localStorage.removeItem("bml:compte"); localStorage.setItem("bml:lastPull:v12:Supabase:22222222-2222-4222-8222-222222222222", "123"); });
  await page.getByRole("button", { name: "+ Tâche" }).click();
  await page.getByRole("form", { name: "Nouvelle tâche" }).getByLabel("Tâche").fill("Tâche de X");
  await page.getByRole("button", { name: "Ajouter" }).click();
  await ouvrirPanneau(page);
  const f = page.getByRole("form", { name: "Connexion" });
  await f.getByLabel("E-mail").fill("sam@exemple.test");
  await f.getByLabel("Mot de passe").fill("unlongmotdepasse");
  await f.getByRole("button", { name: "Se connecter" }).click();
  await page.waitForEvent("load");
  await expect.poll(() => page.evaluate(() => localStorage.getItem("bml:compte"))).toBe(ID);
  await page.getByRole("dialog", { name: "Bienvenue" }).getByRole("button", { name: "Passer" }).click();
  await page.goto("#/productivity/taches");
  await expect(page.getByRole("button", { name: "+ Tâche" })).toBeVisible();
  await expect(page.getByText("Tâche de X")).toHaveCount(0);
});

test("premier compte sur l'appareil : données et sauvegardes d'avant gardées", async ({ page }) => {
  await supabaseSimule(page, () => ({ status: 200, body: { ok: true } }));
  await page.goto("#/productivity/taches");
  await page.evaluate(() => localStorage.removeItem("bml:compte"));
  await page.getByRole("button", { name: "+ Tâche" }).click();
  await page.getByRole("form", { name: "Nouvelle tâche" }).getByLabel("Tâche").fill("Ma tâche d'avant");
  await page.getByRole("button", { name: "Ajouter" }).click();
  await page.goto("#/donnees");
  await page.getByRole("button", { name: "Sauvegarder maintenant" }).click();
  await expect(page.getByRole("region", { name: "Sauvegardes automatiques" }).getByRole("button", { name: "Récupérer" })).toHaveCount(1);
  await ouvrirPanneau(page);
  const f = page.getByRole("form", { name: "Connexion" });
  await f.getByLabel("E-mail").fill("sam@exemple.test");
  await f.getByLabel("Mot de passe").fill("unlongmotdepasse");
  await f.getByRole("button", { name: "Se connecter" }).click();
  await expect.poll(() => page.evaluate(() => localStorage.getItem("bml:compte"))).toBe(ID);
  await page.keyboard.press("Escape");
  await page.goto("#/donnees");
  await expect(page.getByRole("region", { name: "Sauvegardes automatiques" }).getByRole("button", { name: "Récupérer" })).toHaveCount(1);
  await page.goto("#/productivity/taches");
  await expect(page.getByText("Ma tâche d'avant")).toBeVisible();
});

