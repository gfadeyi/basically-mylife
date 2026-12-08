import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { ID, json, seConnecter, supabaseSimule } from "./supabase-simule";

const ALEX = "22222222-2222-4222-8222-222222222222", LOU = "33333333-3333-4333-8333-333333333333", NOA = "44444444-4444-4444-8444-444444444444";
const vide = { status: 204, headers: { "access-control-allow-origin": "*" }, body: "" };

test("sans compte : invitation à se connecter", async ({ page }) => {
  await page.goto("#/amis");
  await expect(page.getByRole("main")).toContainText("Connecte-toi");
});

test("amis : code, demandes, partage des totaux et classement de la semaine", async ({ page, context, browserName }) => {
  if (browserName === "chromium") await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const appels: { m: string; url: string; corps: unknown }[] = [];
  let amis = [
    { de: ALEX, vers: ID, accepte: true },
    { de: LOU, vers: ID, accepte: false }, // demande reçue
    { de: ID, vers: NOA, accepte: false }, // demande envoyée
  ];
  let echec = true; // premier envoi refusé par le serveur
  let partages: { user_id: string; stats: Record<string, number> }[] = [{ user_id: ALEX, stats: { seances: 3, etude_min: 40, taches: 0, habitudes: 1 } }];
  await supabaseSimule(page, () => ({ status: 200, body: {} }), { display_name: "Sam", role: "user", code_ami: "A1B2C3D4E5" });
  await page.route("**/rest/v1/profiles**", (r) => r.request().url().includes("user_id=eq") ? r.fallback()
    : r.fulfill(json([{ user_id: ID, display_name: "Sam" }, { user_id: ALEX, display_name: "Alex" }, { user_id: LOU, display_name: "Lou" }, { user_id: NOA, display_name: "Noa" }])));
  await page.route("**/rest/v1/amis**", (r) => {
    const q = r.request(); appels.push({ m: q.method(), url: q.url(), corps: q.postDataJSON() });
    if (q.method() === "PATCH") { amis = amis.map((a) => (a.de === LOU ? { ...a, accepte: true } : a)); return r.fulfill(vide); }
    if (q.method() === "DELETE") { amis = amis.filter((a) => a.vers !== NOA); return r.fulfill(vide); }
    return r.fulfill(json(amis));
  });
  await page.route("**/rest/v1/partages**", (r) => {
    const q = r.request(); appels.push({ m: q.method(), url: q.url(), corps: q.postDataJSON() });
    if (q.method() === "POST" && echec) return r.fulfill(json({ message: "refusé" }, 400));
    if (q.method() === "POST") { const c = q.postDataJSON(); partages = [...partages.filter((p) => p.user_id !== ID), { user_id: ID, stats: c.stats }]; return r.fulfill(vide); }
    if (q.method() === "DELETE") { if (!q.url().includes("semaine=neq")) partages = partages.filter((p) => p.user_id !== ID); return r.fulfill(vide); }
    return r.fulfill(json(partages));
  });
  await page.route("**/rest/v1/defis**", (r) => r.fulfill(json([]))); // pas de défi (voir defis.spec.ts)
  await page.route("**/rest/v1/rpc/demander_ami", (r) => { appels.push({ m: "RPC", url: "", corps: r.request().postDataJSON() }); return r.fulfill(json(r.request().postDataJSON().p_code.toUpperCase() === "FFFFFFFFFF" ? "envoye" : "introuvable")); });
  await seConnecter(page);
  await expect(page.getByText("sam@exemple.test")).toBeVisible();
  await page.getByRole("button", { name: "Fermer" }).click();

  // une tâche faite cette semaine : comptée dans les totaux partagés
  await page.goto("#/amis");
  const ajout = page.getByRole("region", { name: "Ajouter un ami" });
  await expect(ajout).toContainText("A1B2C3D4E5");
  await ajout.getByRole("button", { name: "Copier" }).click();
  if (browserName === "chromium") expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("A1B2C3D4E5");
  await ajout.getByLabel("Code ami de la personne").fill("0000000000");
  await ajout.getByRole("button", { name: "Envoyer la demande" }).click();
  await expect(ajout.getByRole("alert")).toHaveText("Aucun compte avec ce code.");
  await ajout.getByLabel("Code ami de la personne").fill("ffffffffff");
  await ajout.getByRole("button", { name: "Envoyer la demande" }).click();
  await expect(ajout.getByRole("status")).toContainText("Demande envoyée");
  expect(appels.filter((a) => a.m === "RPC").at(-1)!.corps).toEqual({ p_code: "ffffffffff" });

  const mes = page.getByRole("region", { name: "Mes amis" });
  await expect(mes).toContainText("Mes amis (1)");
  await mes.getByRole("button", { name: "Accepter : Lou" }).click();
  await expect(mes).toContainText("Mes amis (2)");
  expect(appels.find((a) => a.m === "PATCH")!.url).toContain(`de=eq.${LOU}`);
  await mes.getByRole("button", { name: "Annuler : Noa" }).click();
  await expect(mes).not.toContainText("Noa");

  // classement : Alex partage, Lou non ; Sam n'apparaît qu'en activant le partage
  const cl = page.getByRole("region", { name: "Classement de la semaine" });
  await expect(cl.getByRole("listitem")).toHaveCount(1);
  await expect(cl).toContainText("1 ami(s) ne partage(nt) pas");
  await cl.getByRole("checkbox", { name: /Partager mes totaux/ }).click();
  await expect(page.getByRole("region", { name: "Ajouter un ami" }).getByRole("alert")).toContainText("l'envoi a échoué"); // pas de faux succès
  echec = false;
  await cl.getByRole("checkbox", { name: /Partager mes totaux/ }).click(); // décoche
  await cl.getByRole("checkbox", { name: /Partager mes totaux/ }).click(); // recoche
  await expect(cl.getByRole("checkbox", { name: /Partager mes totaux/ })).toBeChecked();
  await expect(cl.getByRole("listitem")).toHaveCount(2);
  await expect(cl.getByRole("listitem").first()).toContainText("Alex");
  await expect(cl.getByRole("listitem").nth(1)).toContainText("Sam (toi)");
  const envoi = appels.filter((a) => a.m === "POST" && a.url.includes("partages")).at(-1)!.corps as { semaine: string; stats: Record<string, number> };
  expect(envoi.semaine).toMatch(/^\d{4}-W\d{2}$/);
  expect(Object.keys(envoi.stats).sort()).toEqual(["etude_min", "habitudes", "seances", "taches"]); // 4 nombres, rien d'autre
  await cl.getByRole("radiogroup", { name: "Classer par" }).getByText("Minutes d'étude", { exact: true }).click();
  await expect(cl.getByRole("listitem").first()).toContainText("40 min");

  const a = await new AxeBuilder({ page }).include("main").withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(a.violations.map((v) => v.id)).toEqual([]);

  // arrêt : tout est effacé du serveur
  await cl.getByRole("checkbox", { name: /Partager mes totaux/ }).click();
  await expect(page.getByRole("region", { name: "Ajouter un ami" }).getByRole("status")).toContainText("tes totaux ont été effacés");
  expect(appels.some((x) => x.m === "DELETE" && x.url.includes("partages") && x.url.includes(`user_id=eq.${ID}`) && !x.url.includes("semaine"))).toBe(true);
  expect(appels.some((x) => x.m === "DELETE" && x.url.includes("semaine=neq."))).toBe(true); // semaines passées effacées à chaque envoi
  await expect(cl.getByRole("listitem")).toHaveCount(1);
});
