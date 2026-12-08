import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const lireIdb = (page: import("@playwright/test").Page, table: string, id: string) =>
  page.evaluate(([t, i]) => new Promise<Record<string, unknown> | undefined>((r) => {
    const o = indexedDB.open("basically-mylife");
    o.onsuccess = () => { const q = o.result.transaction(t).objectStore(t).get(i); q.onsuccess = () => r(q.result); };
  }), [table, id] as const);

test("corbeille : une tâche supprimée se restaure, une note se supprime définitivement", async ({ page }) => {
  await page.goto("#/productivity/taches");
  for (const t of ["Appeler le dentiste", "Ranger le bureau"]) {
    await page.getByRole("button", { name: "+ Tâche" }).click();
    await page.getByRole("form", { name: "Nouvelle tâche" }).getByLabel("Tâche").fill(t);
    await page.getByRole("button", { name: "Ajouter" }).click();
  }
  await page.getByRole("button", { name: "Supprimer « Appeler le dentiste »" }).click();
  await page.getByRole("button", { name: "Supprimer « Ranger le bureau »" }).click();
  await expect(page.getByText("Appeler le dentiste")).toBeHidden();

  await page.goto("#/donnees");
  const c = page.getByRole("region", { name: "Corbeille" });
  await expect(c).toContainText("Productivité");
  await expect(c).toContainText("encore 30 j");
  await c.getByRole("button", { name: "Restaurer Appeler le dentiste" }).click();
  await expect(page.locator("#params-donnees").getByRole("status")).toContainText("« Appeler le dentiste » restauré.");
  await expect(c.getByText("Appeler le dentiste")).toBeHidden();
  await c.getByRole("button", { name: "Supprimer définitivement Ranger le bureau" }).click();
  await expect(c).toContainText("La corbeille est vide.");

  await page.goto("#/productivity/taches");
  await expect(page.getByText("Appeler le dentiste")).toBeVisible();
  await expect(page.getByText("Ranger le bureau")).toBeHidden();
});

test("corbeille : après 30 jours, le contenu est vidé mais la suppression est gardée pour la synchro", async ({ page }) => {
  await page.goto("#/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.evaluate(() => new Promise<void>((r) => {
    const o = indexedDB.open("basically-mylife");
    o.onsuccess = () => {
      const tx = o.result.transaction("todos", "readwrite");
      tx.objectStore("todos").put({ id: "vieux", text: "Tâche très ancienne", day: "2026-01-01", done: 0, order: 1, deleted: 1, updatedAt: Date.now() - 31 * 86_400_000 });
      tx.oncomplete = () => r();
    };
  }));
  await page.reload();
  await expect.poll(() => lireIdb(page, "todos", "vieux"), { timeout: 20_000 }).toMatchObject({ purged: 1, deleted: 1 });
  const v = await lireIdb(page, "todos", "vieux");
  expect(v).not.toHaveProperty("text");
  // nouvelle date de modification : la synchro envoie la version vidée au cloud et aux autres appareils
  expect(Number(v!.updatedAt)).toBeGreaterThan(Date.now() - 60_000);
});

test("sauvegardes : automatique au démarrage, export et import sans doublon, fichier refusé", async ({ page }) => {
  await page.goto("#/productivity/taches");
  await page.getByRole("button", { name: "+ Tâche" }).click();
  await page.getByRole("form", { name: "Nouvelle tâche" }).getByLabel("Tâche").fill("Préparer l'oral");
  await page.getByRole("button", { name: "Ajouter" }).click();
  // la tâche affichée vient de la base : elle est écrite. Sinon, sur une machine lente, on rechargerait une base
  // encore vide et la sauvegarde du jour n'aurait rien à garder (vu en CI grâce à la trace)
  await expect(page.getByText("Préparer l'oral")).toBeVisible();
  await page.reload(); // la sauvegarde du jour est prise quelques secondes après l'ouverture
  await page.goto("#/donnees");
  const s = page.getByRole("region", { name: "Sauvegardes automatiques" });
  await expect(s.getByRole("button", { name: "Récupérer" })).toHaveCount(1, { timeout: 10_000 });
  await s.getByRole("button", { name: "Sauvegarder maintenant" }).click();
  await expect(s.getByRole("button", { name: "Récupérer" })).toHaveCount(1); // une seule par jour, remplacée
  await s.getByRole("button", { name: "Récupérer" }).click();
  await expect(page.locator("#params-donnees").getByRole("status")).toContainText("0 élément(s) récupéré(s).");

  const dl = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exporter mes données" }).click();
  const fichier = await (await dl).path();
  await page.getByLabel("Fichier à importer").setInputFiles(fichier!);
  await expect(page.locator("#params-donnees").getByRole("status")).toContainText("0 élément(s) importé(s).");
  await page.getByLabel("Fichier à importer").setInputFiles({ name: "x.json", mimeType: "application/json", buffer: Buffer.from('{"app":"autre"}') });
  await expect(page.locator("#params-donnees").getByRole("status")).toContainText("n'est pas un export de Basically myLife");
});

test("hors ligne : bandeau rassurant, les modifications restent", async ({ page, context }) => {
  await page.goto("#/productivity/taches");
  await expect(page.getByRole("tabpanel")).toBeVisible();
  await context.setOffline(true);
  await expect(page.getByText("Hors ligne.")).toBeVisible();
  await page.getByRole("button", { name: "+ Tâche" }).click();
  await page.getByRole("form", { name: "Nouvelle tâche" }).getByLabel("Tâche").fill("Écrite sans réseau");
  await page.getByRole("button", { name: "Ajouter" }).click();
  await expect(page.getByText("Écrite sans réseau")).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByText("Hors ligne.")).toBeHidden();
});

test("accessibilité : page Données", async ({ page }) => {
  await page.goto("#/productivity/taches");
  await page.getByRole("button", { name: "+ Tâche" }).click();
  await page.getByRole("form", { name: "Nouvelle tâche" }).getByLabel("Tâche").fill("À jeter");
  await page.getByRole("button", { name: "Ajouter" }).click();
  await page.getByRole("button", { name: "Supprimer « À jeter »" }).click();
  await page.goto("#/donnees");
  await page.getByRole("button", { name: "Sauvegarder maintenant" }).click();
  await expect(page.locator("#params-donnees").getByRole("status")).toBeVisible();
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" ")}`)).toEqual([]);
});
