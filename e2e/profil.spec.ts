import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { ID, json, seConnecter, supabaseSimule } from "./supabase-simule";

const nav = (page: Page) => page.getByRole("navigation", { name: "Navigation principale" }).or(page.locator("header")).first();
const module = (page: Page, nom: string) => page.locator(`a[href="#/${nom}"]`).filter({ visible: true });

test("modules au choix (sans compte) : retirés partout, gardés au rechargement, jamais zéro", async ({ page }) => {
  await page.goto("#/profil");
  const s = page.getByRole("region", { name: "Modules affichés" });
  await expect(page.getByRole("region", { name: "Compte" })).toContainText("Pas connecté");
  await s.getByRole("checkbox", { name: "Sport" }).click();
  await expect(s.getByRole("checkbox", { name: "Sport" })).not.toBeChecked();
  await s.getByRole("checkbox", { name: "Gaming" }).click();
  await expect(module(page, "sport")).toHaveCount(0);
  await expect(module(page, "gaming")).toHaveCount(0);
  // la palette ne propose plus le module
  await page.keyboard.press("Control+k");
  await page.getByRole("combobox").fill("Sport");
  await expect(page.getByRole("option", { name: /^Sport/ })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.reload();
  await expect(page.getByRole("region", { name: "Modules affichés" }).getByRole("checkbox", { name: "Sport" })).not.toBeChecked();
  await expect(module(page, "sport")).toHaveCount(0);
  // jusqu'au dernier : il reste coché et bloqué
  for (const m of ["Productivité", "École", "Carrière"]) await page.getByRole("region", { name: "Modules affichés" }).getByRole("checkbox", { name: m }).click();
  const infos = page.getByRole("region", { name: "Modules affichés" }).getByRole("checkbox", { name: /^Infos/ });
  await expect(infos).toBeChecked();
  await expect(infos).toBeDisabled();
  await page.getByRole("region", { name: "Modules affichés" }).getByRole("checkbox", { name: "Sport" }).click();
  await expect(module(page, "sport").first()).toBeVisible();
  await expect(nav(page)).toBeVisible();
  const a = await new AxeBuilder({ page }).include("main").withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(a.violations.map((v) => v.id)).toEqual([]);
});

test("propriétaire : ses modules principaux restent actifs ; nom visible enregistré sur le serveur", async ({ page }) => {
  let envoye: unknown = null, rien = true;
  await supabaseSimule(page, () => ({ status: 200, body: { ok: true } }), { display_name: "", role: "owner" });
  await page.route("**/rest/v1/profiles**", (r) => {
    if (r.request().method() === "PATCH") { envoye = r.request().postDataJSON(); return r.fulfill(json(rien ? [] : [{ user_id: ID }])); }
    return r.fallback();
  });
  await seConnecter(page);
  await expect(page.getByText("sam@exemple.test")).toBeVisible();
  await page.getByRole("button", { name: "Fermer" }).click();
  await page.goto("#/profil");
  await expect(page.getByRole("region", { name: "Compte" })).toContainText("Propriétaire");
  const s = page.getByRole("region", { name: "Modules affichés" });
  for (const m of ["Productivité", "École", "Sport", "Carrière"]) {
    await expect(s.getByRole("checkbox", { name: m })).toBeChecked();
    await expect(s.getByRole("checkbox", { name: m })).toBeDisabled();
  }
  await expect(s.getByRole("checkbox", { name: "Gaming" })).toBeEnabled();
  const f = page.getByRole("form", { name: "Nom visible des autres" });
  await f.getByRole("textbox").fill("  Sam B.  ");
  await f.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByRole("region", { name: "Toi" }).getByRole("status")).toHaveText(/Enregistrement impossible/); // 0 ligne écrite : pas de faux succès
  rien = false;
  await f.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByRole("region", { name: "Toi" }).getByRole("status")).toHaveText("Nom enregistré.");
  expect(envoye).toEqual({ display_name: "Sam B." });
  // rôle gardé sur l'appareil : connu dès l'ouverture suivante
  expect(await page.evaluate(() => localStorage.getItem("bml:role"))).toBe("owner");
  // déconnexion, serveur injoignable (hors ligne) : on est quand même déconnecté de cet appareil, plus de rôle
  await page.route("**/auth/v1/logout**", (r) => r.abort("internetdisconnected"));
  await page.getByRole("button", { name: /Synchronisé|Synchronisation|Cloud/ }).first().click();
  await page.getByRole("button", { name: "Déconnexion" }).click();
  await expect.poll(() => page.evaluate(() => localStorage.getItem("bml:role"))).toBeNull();
  // déconnexion voulue : pas d'erreur affichée, et pas de bandeau « session perdue » au prochain lancement
  expect(await page.evaluate(() => localStorage.getItem("bml:manualSignOut"))).toBe("1");
  await expect(page.getByText(/fetch|Failed/i)).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByText(/session.*(perdue|expirée)/i)).toHaveCount(0);
});

test.describe("premier lancement", () => {
  test.use({ storageState: { cookies: [], origins: [] } });
  test("bienvenue : on choisit ses modules", async ({ page }) => {
    await page.goto("/");
    const d = page.getByRole("dialog", { name: "Bienvenue" });
    await d.getByText("Gaming", { exact: true }).click(); // cases visuellement masquées : on clique l'étiquette
    await d.getByText("Carrière", { exact: true }).click();
    await expect(d.getByRole("checkbox", { name: "Gaming" })).not.toBeChecked();
    await d.getByRole("button", { name: "C'est parti" }).click();
    await expect(d).toBeHidden();
    await expect(module(page, "gaming")).toHaveCount(0);
    await expect(module(page, "career")).toHaveCount(0);
    await expect(module(page, "sport").first()).toBeVisible();
  });
});

test("lien vers un module retiré : explication et lien vers Mon profil", async ({ page }) => {
  await page.goto("#/profil");
  await page.getByRole("region", { name: "Modules affichés" }).getByRole("checkbox", { name: "Sport" }).click();
  await page.goto("#/sport/seance");
  await expect(page.getByRole("main")).toContainText("Le module « Sport » est retiré de ton affichage");
  await page.getByRole("link", { name: "remets-le dans Mon profil" }).click();
  await expect(page.getByRole("region", { name: "Modules affichés" })).toBeVisible();
});
