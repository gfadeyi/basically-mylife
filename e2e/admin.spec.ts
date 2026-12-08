import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { ID, json, seConnecter, supabaseSimule } from "./supabase-simule";

const AUTRE = "22222222-2222-4222-8222-222222222222";
const jours = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString();

/** Faux Supabase d'un propriétaire : profils, invitations (GET / POST / DELETE enregistrés). */
async function proprietaire(page: Page, role = "owner") {
  const appels: { methode: string; url: string; corps: unknown }[] = [];
  let invitations = [
    { code: "ABCDEFGH", created_at: jours(-2), expires_at: jours(28), used_by: null, used_at: null },
    { code: "JKLMNPQR", created_at: jours(-10), expires_at: jours(20), used_by: AUTRE, used_at: jours(-9) },
    { code: "STUVWXYZ", created_at: jours(-40), expires_at: jours(-10), used_by: null, used_at: null },
    { code: "23456789", created_at: jours(-20), expires_at: jours(10), used_by: null, used_at: jours(-19) }, // compte invité supprimé
  ] as { code: string; created_at: string; expires_at: string; used_by: string | null; used_at: string | null }[];
  await supabaseSimule(page, () => ({ status: 200, body: { ok: true } }), { display_name: "Sam", role });
  await page.route("**/rest/v1/profiles**", (r) => {
    if (r.request().url().includes("user_id=eq")) return r.fallback(); // profil du compte connecté
    return r.fulfill(json([
      { user_id: ID, display_name: "Sam", role: "owner", created_at: jours(-100) },
      { user_id: AUTRE, display_name: "Alex", role: "user", created_at: jours(-9) },
    ]));
  });
  await page.route("**/rest/v1/invitations**", (r) => {
    const q = r.request();
    appels.push({ methode: q.method(), url: q.url(), corps: q.postDataJSON() });
    if (q.method() === "POST") { invitations = [{ ...q.postDataJSON(), created_at: jours(0), expires_at: jours(30), used_by: null, used_at: null }, ...invitations]; return r.fulfill(json(null, 201)); }
    if (q.method() === "DELETE") {
      const code = new URL(q.url()).searchParams.get("code")!.replace("eq.", "");
      const avant = invitations.length;
      invitations = invitations.filter((i) => i.code !== code || i.used_at);
      return r.fulfill(json(avant === invitations.length ? [] : [{ code }]));
    }
    return r.fulfill(json(invitations));
  });
  await seConnecter(page);
  await expect(page.getByText("sam@exemple.test")).toBeVisible();
  await page.getByRole("button", { name: "Fermer" }).click();
  return appels;
}

test("administration : invitations (créer, copier, retirer) et comptes", async ({ page, context, browserName }) => {
  if (browserName === "chromium") await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const appels = await proprietaire(page);
  await page.goto("#/profil");
  await page.getByRole("link", { name: "Administration (invitations, comptes)" }).click();
  const inv = page.getByRole("region", { name: "Invitations" });
  await expect(inv.locator("code", { hasText: "ABCD-EFGH" })).toBeVisible();
  await expect(inv.locator("li", { hasText: "JKLM-NPQR" })).toContainText(/utilisée\s*par Alex/);
  await expect(inv.locator("li", { hasText: "STUV-WXYZ" })).toContainText("expirée");
  await expect(inv.locator("li", { hasText: "2345-6789" })).toContainText("utilisée");
  await expect(inv.getByRole("button", { name: "Copier le code 2345-6789" })).toHaveCount(0);
  await expect(inv.getByRole("button", { name: "Retirer l'invitation JKLM-NPQR" })).toHaveCount(0); // utilisée : rien à retirer
  const comptes = page.getByRole("region", { name: "Comptes" });
  await expect(comptes).toContainText("Comptes (2)");
  await expect(comptes).toContainText("Sam (toi)");
  await expect(comptes).not.toContainText("@");

  await inv.getByRole("button", { name: "Créer une invitation" }).click();
  await expect(inv.getByRole("status")).toContainText("Invitation créée");
  const cree = appels.find((a) => a.methode === "POST")!.corps as { code: string; created_by: string };
  expect(cree.code).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);
  expect(cree.created_by).toBe(ID);
  const affiche = `${cree.code.slice(0, 4)}-${cree.code.slice(4)}`;
  await expect(inv.locator("code", { hasText: affiche })).toBeVisible();

  await inv.getByRole("button", { name: `Copier le code ${affiche}` }).click();
  await expect(inv.getByRole("status")).toHaveText(`Code ${affiche} copié.`);
  if (browserName === "chromium") expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(affiche);

  await inv.getByRole("button", { name: "Retirer l'invitation ABCD-EFGH" }).click();
  await expect(inv.getByRole("status")).toHaveText("Invitation ABCD-EFGH retirée.");
  await expect(inv.locator("code", { hasText: "ABCD-EFGH" })).toHaveCount(0);
  const retrait = appels.find((a) => a.methode === "DELETE")!.url;
  expect(retrait).toContain("used_at=is.null"); // jamais une invitation déjà utilisée

  const a = await new AxeBuilder({ page }).include("main").withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(a.violations.map((v) => v.id)).toEqual([]);
});

test("administration : refusée à un membre et sans compte", async ({ page }) => {
  await page.goto("#/admin");
  await expect(page.getByRole("main")).toContainText("Connecte-toi pour accéder à l'administration.");
  const appels = await proprietaire(page, "user");
  await page.goto("#/admin");
  await expect(page.getByRole("main")).toContainText("Réservé au propriétaire de l'instance.");
  await expect(page.getByRole("button", { name: "Créer une invitation" })).toHaveCount(0);
  expect(appels).toEqual([]); // rien n'est même demandé au serveur
});
