import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { ID, json, seConnecter, supabaseSimule } from "./supabase-simule";

const ALEX = "22222222-2222-4222-8222-222222222222", LOU = "33333333-3333-4333-8333-333333333333";
const vide = { status: 204, headers: { "access-control-allow-origin": "*" }, body: "" };

test("défis de la semaine : créer avec des amis, progression, quitter et supprimer", async ({ page }) => {
  const appels: { m: string; url: string; corps: unknown }[] = [];
  let echecInscription = true;
  let defis = [{ id: "d-alex", titre: "5 séances", metrique: "seances", objectif: 5, createur: ALEX }];
  const progression: Record<string, { user_id: string; nom: string; valeur: number | null }[]> = {
    "d-alex": [{ user_id: ALEX, nom: "Alex", valeur: 5 }, { user_id: ID, nom: "Sam", valeur: null }],
  };
  await supabaseSimule(page, () => ({ status: 200, body: {} }), { display_name: "Sam", role: "user", code_ami: "A1B2C3D4E5" });
  await page.route("**/rest/v1/profiles**", (r) => r.request().url().includes("user_id=eq") ? r.fallback()
    : r.fulfill(json([{ user_id: ID, display_name: "Sam" }, { user_id: ALEX, display_name: "Alex" }, { user_id: LOU, display_name: "Lou" }])));
  await page.route("**/rest/v1/amis**", (r) => r.fulfill(json([{ de: ALEX, vers: ID, accepte: true }, { de: ID, vers: LOU, accepte: true }])));
  await page.route("**/rest/v1/partages**", (r) => r.fulfill(r.request().method() === "GET" ? json([]) : vide));
  await page.route("**/rest/v1/defis**", (r) => {
    const q = r.request(); appels.push({ m: q.method(), url: q.url(), corps: q.postDataJSON() });
    if (q.method() === "POST") { const c = q.postDataJSON(); const id = `d-${defis.length}`; defis = [...defis, { ...c, id }]; progression[id] = []; return r.fulfill(json({ id }, 201)); }
    if (q.method() === "DELETE") { const id = new URL(q.url()).searchParams.get("id")!.replace("eq.", ""); defis = defis.filter((d) => d.id !== id); return r.fulfill(vide); }
    return r.fulfill(json(defis));
  });
  await page.route("**/rest/v1/defi_participants**", (r) => {
    const q = r.request(); appels.push({ m: q.method(), url: q.url(), corps: q.postDataJSON() });
    if (q.method() === "POST") {
      if (echecInscription) return r.fulfill(json({ message: "refusé" }, 403));
      const rows = q.postDataJSON() as { defi_id: string; user_id: string }[];
      progression[rows[0].defi_id] = rows.map((x) => ({ user_id: x.user_id, nom: x.user_id === ID ? "Sam" : "Lou", valeur: x.user_id === LOU ? 1 : null }));
      return r.fulfill(vide);
    }
    if (q.method() === "DELETE") { defis = defis.filter((d) => d.id !== "d-alex"); return r.fulfill(vide); }
    return r.fulfill(json([]));
  });
  await page.route("**/rest/v1/rpc/progression_defi", (r) => r.fulfill(json(progression[r.request().postDataJSON().p_defi] ?? [])));
  await seConnecter(page);
  await expect(page.getByText("sam@exemple.test")).toBeVisible();
  await page.getByRole("button", { name: "Fermer" }).click();
  await page.goto("#/amis");

  const zone = page.getByRole("region", { name: "Défis de la semaine" });
  const dAlex = zone.getByRole("listitem").filter({ hasText: "5 séances" }).first();
  await expect(dAlex).toContainText("objectif 5 séances");
  await expect(dAlex).toContainText("réussi ✓");
  await expect(dAlex).toContainText("ne partage pas");
  await expect(zone).toContainText("Active le partage");

  const f = page.getByRole("form", { name: "Nouveau défi" });
  await expect(f.getByRole("button", { name: "Lancer le défi" })).toBeDisabled(); // aucun ami choisi
  await f.getByLabel("Mesure").selectOption({ label: "Minutes d'étude" });
  await f.getByLabel("Objectif").fill("120");
  await f.getByText("Lou", { exact: true }).click();
  // inscription refusée : le défi créé est annulé, pas de défi fantôme
  await f.getByRole("button", { name: "Lancer le défi" }).click();
  await expect(page.getByRole("region", { name: "Ajouter un ami" }).getByRole("alert")).toContainText("Action impossible");
  expect(appels.some((a) => a.m === "DELETE" && a.url.includes("defis?") && a.url.includes("id=eq.d-1"))).toBe(true);
  echecInscription = false;
  await f.getByRole("button", { name: "Lancer le défi" }).click();
  await expect(page.getByRole("region", { name: "Ajouter un ami" }).getByRole("status")).toHaveText("Défi lancé.");
  const cree = appels.filter((a) => a.m === "POST" && a.url.includes("/defis")).at(-1)!.corps as Record<string, unknown>;
  expect(cree).toMatchObject({ createur: ID, titre: "120 min cette semaine", metrique: "etude_min", objectif: 120 });
  expect(cree.semaine).toMatch(/^\d{4}-W\d{2}$/);
  const inscrits = appels.filter((a) => a.m === "POST" && a.url.includes("defi_participants")).at(-1)!.corps as { user_id: string }[];
  expect(inscrits.map((x) => x.user_id).sort()).toEqual([ID, LOU].sort());
  const nouveau = zone.getByRole("listitem").filter({ hasText: "120 min cette semaine" }).first();
  await expect(nouveau).toContainText("1 min");
  await expect(nouveau.getByRole("progressbar", { name: "Progression de Lou" })).toBeVisible();

  const a = await new AxeBuilder({ page }).include("main").withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(a.violations.map((v) => v.id)).toEqual([]);

  // défi d'Alex : on le quitte (sa ligne de participation) ; le sien : on le supprime
  await zone.getByRole("button", { name: "Quitter le défi 5 séances" }).click();
  await expect(zone.getByText("5 séances", { exact: true })).toHaveCount(0);
  expect(appels.some((x) => x.m === "DELETE" && x.url.includes("defi_participants") && x.url.includes(`user_id=eq.${ID}`))).toBe(true);
  await zone.getByRole("button", { name: "Supprimer le défi 120 min cette semaine" }).click();
  await expect(zone).toContainText("Aucun défi en cours cette semaine.");
});
