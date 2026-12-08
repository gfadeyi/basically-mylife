import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("tâches : priorité, répétition, nouvelle occurrence une seule fois, retard reporté", async ({ page }) => {
  await page.goto("#/productivity/taches");
  await page.getByRole("button", { name: "+ Tâche" }).click();
  const f = page.getByRole("form", { name: "Nouvelle tâche" });
  await f.getByLabel("Tâche").fill("Sortir les poubelles");
  await f.getByLabel("Priorité").selectOption({ label: "Haute" });
  await f.getByLabel("Répéter").selectOption("day");
  await f.getByRole("button", { name: "Ajouter" }).click();
  await page.getByRole("button", { name: "+ Tâche" }).click();
  await f.getByLabel("Tâche").fill("Lire un chapitre");
  await f.getByRole("button", { name: "Ajouter" }).click();

  const list = page.getByRole("tabpanel");
  // priorité haute en premier
  await expect(list.getByRole("listitem").first()).toContainText("Sortir les poubelles");
  await expect(list.getByRole("listitem").first()).toContainText("Haute");
  await expect(list.getByRole("listitem").first()).toContainText("Chaque jour");

  // cocher deux fois ne crée qu'une seule occurrence demain
  const cb = page.getByRole("checkbox", { name: "Fait : Sortir les poubelles" });
  await cb.click(); await expect(cb).toBeChecked();
  await cb.click(); await expect(cb).not.toBeChecked();
  await cb.click(); await expect(cb).toBeChecked();
  await page.getByRole("button", { name: "7 prochains jours" }).click();
  await expect(list.getByText("Sortir les poubelles")).toHaveCount(2);

  // modifier : retirer la priorité
  await list.getByRole("button", { name: "Lire un chapitre", exact: true }).click();
  const e = page.getByRole("form", { name: "Modifier la tâche" });
  const hier = await page.evaluate(() => { const d = new Date(); d.setDate(d.getDate() - 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; });
  await e.getByLabel("Jour", { exact: true }).fill(hier);
  await e.getByRole("button", { name: "Enregistrer" }).click();
  await page.getByRole("button", { name: /En retard \(1\)/ }).click();
  await page.getByRole("button", { name: "Tout reporter à aujourd'hui" }).click();
  await expect(page.getByRole("button", { name: "En retard" })).toBeVisible();
  await page.getByRole("button", { name: "Aujourd'hui", exact: true }).click();
  await expect(list.getByText("Lire un chapitre")).toBeVisible();

  // la tuile de l'accueil montre les mêmes tâches, triées
  await page.goto("#/");
  const tile = page.getByRole("region", { name: /Todo du jour/ });
  await expect(tile.getByRole("listitem").first()).toContainText("Lire un chapitre"); // à faire avant fait
});

test("notes : dossier, aperçu Markdown, recherche, épingler", async ({ page }) => {
  await page.goto("#/productivity/notes");
  await page.getByRole("button", { name: "+ Note" }).click();
  await page.getByRole("textbox", { name: /^Contenu de la note/ }).fill("# Révisions SQL\n\n- **jointures**\n- index");
  const dossier = page.getByRole("combobox", { name: "Dossier" });
  await dossier.fill("Cours/BDD");
  await dossier.blur();
  await page.getByRole("button", { name: "Aperçu" }).click();
  await expect(page.getByRole("heading", { name: "Révisions SQL" })).toBeVisible();
  await expect(page.locator("strong", { hasText: "jointures" })).toBeVisible();

  await page.getByRole("button", { name: "+ Note" }).click();
  await page.getByRole("textbox", { name: /^Contenu de la note/ }).fill("Idées de week-end");
  await page.getByRole("button", { name: "Épingler" }).click();

  const nav = page.getByRole("navigation", { name: "Dossiers" });
  await expect(nav.getByRole("button", { name: /Cours$/ })).toBeVisible(); // dossier parent listé
  await nav.getByRole("button", { name: /BDD/ }).click();
  const notes = page.getByRole("list", { name: "Notes" });
  await expect(notes.getByRole("listitem")).toHaveCount(1);
  await nav.getByRole("button", { name: /Toutes les notes/ }).click();
  await expect(notes.getByRole("listitem").first()).toContainText("Idées de week-end"); // épinglée en tête
  await page.getByRole("searchbox", { name: "Rechercher dans les notes" }).fill("jointures");
  await expect(notes.getByRole("listitem")).toHaveCount(1);
  await page.reload();
  await expect(page.getByRole("list", { name: "Notes" }).getByText("Révisions SQL")).toBeVisible();
});

test("revue de la semaine : bilan, report, questions gardées", async ({ page }) => {
  await page.goto("#/productivity/taches");
  for (const t of ["Faite", "Pas faite"]) {
    await page.getByRole("button", { name: "+ Tâche" }).click();
    await page.getByRole("form", { name: "Nouvelle tâche" }).getByLabel("Tâche").fill(t);
    await page.getByRole("button", { name: "Ajouter" }).click();
  }
  await page.getByRole("checkbox", { name: "Fait : Faite" }).click();
  await page.goto("#/productivity/revue");
  await expect(page.getByText("50 %")).toBeVisible();
  const q = page.getByRole("textbox", { name: "Ce qui a bien marché" });
  await q.fill("Le sport le matin");
  await q.blur();
  await page.getByRole("button", { name: /Tout reporter au lundi/ }).click();
  await expect(page.getByRole("region", { name: "Pas faites" })).toBeHidden();
  await page.reload();
  await expect(page.getByRole("textbox", { name: "Ce qui a bien marché" })).toHaveValue("Le sport le matin");
  await page.getByRole("button", { name: "Semaine suivante" }).click();
  // la tâche reportée est à venir : la revue de la semaine suivante ne la compte pas encore
  await expect(page.getByRole("region", { name: "Pas faites" })).toBeHidden();
  await expect(page.getByRole("textbox", { name: "Ce qui a bien marché" })).toHaveValue("");
  // chaque semaine garde ses réponses : passer de l'une à l'autre n'affiche ni n'écrase celles de l'autre
  const q2 = page.getByRole("textbox", { name: "Ce qui a bien marché" });
  await q2.fill("Semaine B");
  await q2.blur();
  await page.getByRole("button", { name: "Semaine précédente" }).click();
  await expect(page.getByRole("textbox", { name: "Ce qui a bien marché" })).toHaveValue("Le sport le matin");
  await page.getByRole("textbox", { name: "Ce qui a bien marché" }).focus();
  await page.getByRole("textbox", { name: "Ce qui a bien marché" }).blur();
  await page.getByRole("button", { name: "Semaine suivante" }).click();
  await expect(page.getByRole("textbox", { name: "Ce qui a bien marché" })).toHaveValue("Semaine B");
});

for (const tab of ["taches", "notes", "revue", "raccourcis"]) {
  test(`accessibilité : productivité ${tab}`, async ({ page }) => {
    await page.goto(`#/productivity/${tab}`);
    await page.getByRole("tabpanel").waitFor();
    if (tab === "taches") await page.getByRole("button", { name: "+ Tâche" }).click();
    if (tab === "notes") await page.getByRole("button", { name: "+ Note" }).click();
    const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
    expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" ")}`)).toEqual([]);
  });
}
