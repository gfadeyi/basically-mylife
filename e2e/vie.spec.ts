import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("habitudes : création, coche du jour, série, tuile, archivage", async ({ page }) => {
  await page.goto("#/productivity/habitudes");
  await page.getByRole("button", { name: "+ Habitude" }).click();
  await page.getByRole("form", { name: "Nouvelle habitude" }).getByLabel("Habitude").fill("Lire 20 minutes");
  await page.getByRole("button", { name: "Ajouter" }).click();
  const row = page.getByRole("row", { name: /Lire 20 minutes/ });
  const auj = row.locator("button[aria-pressed]").last(); // la case d'aujourd'hui est la dernière
  // les jours avant la création ne se cochent pas (ils ne compteraient pas dans la série)
  await expect(row.locator("button[aria-pressed]").first()).toBeDisabled();
  await auj.click();
  await expect(row.getByRole("button", { pressed: true })).toHaveCount(1);
  await expect(row).toContainText("🔥 1");
  // les jours avant la création ne font pas baisser le taux
  if (!test.info().project.name.includes("telephone")) await expect(row).toContainText("100 %"); // colonne 30 j masquée sur téléphone

  await page.goto("#/aujourdhui");
  const tile = page.getByRole("region", { name: /Habitudes du jour/ });
  await expect(tile.getByRole("checkbox", { name: "Lire 20 minutes" })).toBeChecked();
  await tile.getByRole("checkbox", { name: "Lire 20 minutes" }).click();
  await expect(tile.getByRole("checkbox", { name: "Lire 20 minutes" })).not.toBeChecked();
  await tile.getByRole("checkbox", { name: "Lire 20 minutes" }).click(); // recocher réutilise la même case

  await page.goto("#/productivity/habitudes");
  await expect(page.getByRole("row", { name: /Lire 20 minutes/ }).getByRole("button", { pressed: true })).toHaveCount(1);
  await page.getByRole("row", { name: /Lire 20 minutes/ }).getByRole("button", { name: "Lire 20 minutes", exact: true }).click();
  await page.getByRole("form", { name: "Modifier l'habitude" }).getByRole("button", { name: "Archiver" }).click();
  await expect(page.getByText(/Aucune habitude\./)).toBeVisible();
  await page.getByRole("button", { name: "Archivées" }).click();
  await expect(page.getByRole("row", { name: /Lire 20 minutes/ })).toBeVisible();
});

test("journal : humeur et texte gardés, jour précédent, recherche", async ({ page }) => {
  await page.goto("#/productivity/journal");
  await page.getByTitle("Bonne", { exact: true }).click(); // état venu de la base : on clique l'étiquette
  await expect(page.getByRole("radio", { name: "Bonne", exact: true })).toBeChecked();
  const t = page.getByRole("textbox", { name: "Ce que je retiens de la journée" });
  await t.fill("Bonne séance de révisions SQL.");
  await page.getByRole("button", { name: "Jour précédent" }).click(); // force l'enregistrement
  await expect(page.getByRole("textbox", { name: "Ce que je retiens de la journée" })).toHaveValue("");
  await page.getByRole("textbox", { name: "Ce que je retiens de la journée" }).fill("Hier");
  await page.getByRole("button", { name: "Jour suivant" }).click();
  // les deux textes sont en base (la recherche lit la base) avant de recharger
  await page.getByRole("searchbox", { name: "Rechercher dans le journal" }).fill("hier");
  await expect(page.getByRole("list", { name: "Résultats" }).getByRole("button")).toHaveCount(1);
  await page.getByRole("searchbox", { name: "Rechercher dans le journal" }).fill("révisions");
  await expect(page.getByRole("list", { name: "Résultats" }).getByRole("button")).toHaveCount(1);
  await page.getByRole("searchbox", { name: "Rechercher dans le journal" }).fill("");
  await page.reload();
  await expect(page.getByRole("textbox", { name: "Ce que je retiens de la journée" })).toHaveValue("Bonne séance de révisions SQL.");
  await expect(page.getByRole("radio", { name: "Bonne", exact: true })).toBeChecked();
  await page.getByRole("searchbox", { name: "Rechercher dans le journal" }).fill("hier");
  await page.getByRole("list", { name: "Résultats" }).getByRole("button").click();
  await expect(page.getByRole("textbox", { name: "Ce que je retiens de la journée" })).toHaveValue("Hier");
});

test("objectifs : chiffré et par étapes, avancement", async ({ page }) => {
  await page.goto("#/productivity/objectifs");
  await page.getByRole("button", { name: "+ Objectif" }).click();
  let f = page.getByRole("form", { name: "Nouvel objectif" });
  await f.getByLabel("Objectif").fill("Lire 12 livres");
  await f.getByLabel("Cible").fill("12");
  await f.getByLabel("Unité").fill("livres");
  await f.getByRole("button", { name: "Ajouter" }).click();
  const lire = page.getByRole("article", { name: "Lire 12 livres" });
  // objectif chiffré sans cible : refusé avec un message
  await page.getByRole("button", { name: "+ Objectif" }).click();
  f = page.getByRole("form", { name: "Nouvel objectif" });
  await f.getByLabel("Objectif").fill("Sans cible");
  await f.getByLabel("Cible").fill("");
  await f.getByLabel("Cible").evaluate((el: HTMLInputElement) => el.removeAttribute("required"));
  await f.getByRole("button", { name: "Ajouter" }).click();
  await expect(f.getByRole("alert")).toContainText("cible supérieure à 0");
  await f.getByRole("button", { name: "Annuler" }).click();
  for (let i = 0; i < 3; i++) await lire.getByRole("button", { name: "Ajouter 1 à Lire 12 livres" }).click();
  await expect(lire).toContainText("3 / 12 livres");
  await expect(lire.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "25");

  await page.getByRole("button", { name: "+ Objectif" }).click();
  f = page.getByRole("form", { name: "Nouvel objectif" });
  await f.getByLabel("Objectif").fill("Mettre en ligne mon portfolio");
  await f.getByLabel("Par étapes").check();
  await f.getByRole("button", { name: "Ajouter" }).click();
  const site = page.getByRole("article", { name: "Mettre en ligne mon portfolio" });
  for (const s of ["Maquette", "Développement"]) {
    await site.getByLabel(/Nouvelle étape/).fill(s);
    await site.getByLabel(/Nouvelle étape/).press("Enter");
  }
  await site.getByRole("checkbox", { name: "Maquette" }).click();
  await expect(site.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "50");
  await site.getByRole("button", { name: "Retirer l'étape Maquette" }).click();
  await expect(site.getByRole("checkbox")).toHaveCount(1);
  await expect(site.getByRole("checkbox", { name: "Développement" })).not.toBeChecked();
  await site.getByLabel(/Nouvelle étape/).fill("Maquette");
  await site.getByLabel(/Nouvelle étape/).press("Enter");
  await site.getByRole("checkbox", { name: "Maquette" }).click();
  await expect(site.getByRole("checkbox", { name: "Maquette" })).toBeChecked(); // l'état vient de la base (liveQuery) : enregistré
  await page.reload();
  await expect(page.getByRole("article", { name: "Mettre en ligne mon portfolio" }).getByRole("checkbox", { name: "Maquette" })).toBeChecked();
});

test("mode focus : choix de la tâche, minuteur, raccourcis bloqués, tâche terminée", async ({ page }) => {
  // 10 h : les 25 min de la séance ne franchissent pas minuit (la tâche changerait de jour)
  await page.clock.install({ time: new Date(new Date().setHours(10, 0, 0, 0)) });
  await page.goto("#/productivity/taches");
  await page.getByRole("button", { name: "+ Tâche" }).click();
  await page.getByRole("form", { name: "Nouvelle tâche" }).getByLabel("Tâche").fill("Rédiger le rapport");
  await page.getByRole("button", { name: "Ajouter" }).click();
  await page.getByRole("button", { name: "Mode focus" }).click();
  const d = page.getByRole("dialog", { name: "Mode focus" });
  await d.getByLabel("Sur quoi ?").selectOption({ label: "Rédiger le rapport" });
  await d.getByRole("button", { name: "Commencer" }).click();
  const ecran = page.getByRole("dialog", { name: "Mode focus" });
  await expect(ecran.getByRole("heading", { name: "Rédiger le rapport" })).toBeVisible();
  await expect(ecran.getByRole("timer")).toHaveText(/^(25:00|24:5\d)$/); // le temps continue de couler
  // le focus clavier reste dans l'écran de focus
  for (let i = 0; i < 4; i++) await page.keyboard.press("Tab");
  expect(await page.evaluate(() => !!document.activeElement?.closest('[aria-label="Mode focus"]'))).toBe(true);
  await page.keyboard.press("g"); await page.keyboard.press("s");
  await expect(page).toHaveURL(/productivity\/taches/); // pas de navigation pendant le focus
  await page.reload(); // la séance reprend après un rechargement
  await page.clock.fastForward("25:01");
  await expect(page.getByRole("dialog", { name: "Mode focus" }).getByRole("timer")).toHaveText("00:00");
  await expect(page.getByText("Séance terminée")).toBeVisible();
  await page.getByRole("button", { name: "Tâche terminée" }).click();
  await expect(page.getByRole("dialog", { name: "Mode focus" })).toBeHidden();
  await expect(page.getByRole("checkbox", { name: "Fait : Rédiger le rapport" })).toBeChecked();
});

for (const tab of ["habitudes", "journal", "objectifs"]) {
  test(`accessibilité : ${tab}`, async ({ page }) => {
    await page.goto(`#/productivity/${tab}`);
    await page.getByRole("tabpanel").waitFor();
    const add = { habitudes: "+ Habitude", objectifs: "+ Objectif", journal: "" }[tab]!;
    if (add) await page.getByRole("button", { name: add }).click();
    const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
    expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" ")}`)).toEqual([]);
  });
}

test("accessibilité : mode focus", async ({ page }) => {
  await page.goto("#/productivity/taches");
  await page.getByRole("button", { name: "Mode focus" }).click();
  let r = await new AxeBuilder({ page }).include('[role="dialog"]').withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(r.violations.map((v) => v.id)).toEqual([]);
  await page.getByRole("button", { name: "Commencer" }).click();
  r = await new AxeBuilder({ page }).include('[role="dialog"]').withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(r.violations.map((v) => v.id)).toEqual([]);
});
