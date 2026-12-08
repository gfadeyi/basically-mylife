import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { json, seConnecter, supabaseSimule } from "./supabase-simule";

const VIEUX = Date.parse("2026-01-10T10:00:00Z"); // bien avant le dernier envoi : le curseur seul ne le renverrait pas
const tache = (id: string, title: string) => ({ id, title, day: "2026-01-10", done: 0, updatedAt: VIEUX, deleted: 0 });
const SAUVEGARDE = { app: "basically-mylife", exportedAt: VIEUX, tables: { todos: [tache("serveur-1", "Rendre le mémoire")] } };

test("sauvegardes du serveur : liste, récupération envoyée au cloud, téléchargement ; table absente expliquée", async ({ page }) => {
  await supabaseSimule(page, () => ({ status: 200, body: {} }));
  const envoyes: string[] = [];
  await page.route("**/rest/v1/records**", (r) => {
    if (r.request().method() === "POST") for (const x of r.request().postDataJSON() as { id: string }[]) envoyes.push(x.id);
    return r.fulfill(r.request().method() === "GET" ? json([]) : { status: 201, headers: { "access-control-allow-origin": "*" }, body: "" });
  });
  let absente = true;
  await page.route("**/rest/v1/sauvegardes_serveur**", (r) => {
    if (absente) return r.fulfill(json({ code: "PGRST205", message: "Could not find the table 'public.sauvegardes_serveur' in the schema cache" }, 404));
    const url = new URL(r.request().url());
    if (url.searchParams.get("select") === "donnees") return r.fulfill(json({ donnees: SAUVEGARDE }));
    return r.fulfill(json([{ jour: "2026-12-07", lignes: 1, taille: 2048 }]));
  });

  // hors connexion : explication
  await page.goto("#/donnees");
  const s = page.getByRole("region", { name: "Sauvegardes du serveur" });
  await expect(s).toContainText("Connecte-toi au cloud pour les voir.");

  await seConnecter(page);
  await page.getByRole("button", { name: "Fermer" }).click();
  await page.goto("#/donnees");
  await expect(s).toContainText("Pas encore activées sur le serveur (supabase/entretien.sql).");

  absente = false;
  await page.reload();
  await expect(s.getByRole("listitem")).toHaveCount(1);
  await expect(s).toContainText("lundi 7 décembre");
  await expect(s).toContainText("1 éléments · 2 ko");
  const a = await new AxeBuilder({ page }).include("[aria-label='Sauvegardes du serveur']").withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(a.violations.map((v) => v.id)).toEqual([]);

  // une synchro est déjà passée : le curseur d'envoi est devant la date de l'élément récupéré
  await expect.poll(() => page.evaluate(() => Object.keys(localStorage).some((k) => k.startsWith("bml:lastPush:"))), { timeout: 10_000 }).toBe(true);
  envoyes.length = 0;
  await s.getByRole("button", { name: /Récupérer la sauvegarde du serveur du 2026-12-07/ }).click();
  await expect(page.getByText("1 élément(s) récupéré(s).")).toBeVisible();
  await expect.poll(() => envoyes, { timeout: 15_000 }).toContain("serveur-1"); // envoyé au cloud malgré sa date ancienne
  await expect.poll(() => page.evaluate(() => localStorage.getItem("bml:toutRenvoyer"))).toBeNull();

  const dl = page.waitForEvent("download");
  await s.getByRole("button", { name: /Télécharger la sauvegarde du serveur du 2026-12-07/ }).click();
  expect((await dl).suggestedFilename()).toMatch(/^basically-mylife-2026-01-10\.json$/);

});
