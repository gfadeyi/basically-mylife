import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const iso = (d: number) => new Date(Date.now() + d * 86_400_000).toLocaleDateString("sv-SE");

test("devoir complet : fiche, étapes, Kanban et calendrier", async ({ page }) => {
  await page.goto("#/ecole/devoirs");
  await page.getByRole("button", { name: "+ Devoir" }).click();
  const dlg = page.getByRole("dialog");
  await dlg.getByLabel("Intitulé").fill("TP VLAN");
  await dlg.getByLabel("Matière").fill("Réseaux");
  await dlg.getByLabel("Pour le").fill(iso(2));
  await dlg.getByLabel("Priorité").selectOption({ label: "Haute" });
  await dlg.getByLabel("Temps estimé (min)").fill("90");
  await dlg.getByLabel("Nouvelle étape").fill("Maquette Packet Tracer");
  await dlg.getByLabel("Nouvelle étape").press("Enter");
  await dlg.getByLabel("Lien (sujet, Moodle, dépôt…)").fill("javascript:alert(1)");
  await dlg.getByRole("button", { name: "Enregistrer" }).click();
  await expect(dlg.getByRole("alert")).toContainText("http");
  await dlg.getByLabel("Lien (sujet, Moodle, dépôt…)").fill("https://exemple.fr/sujet");
  await dlg.getByRole("button", { name: "Enregistrer" }).click();

  const todo = page.getByRole("region", { name: /^À faire/ });
  await expect(todo).toContainText("TP VLAN");
  await expect(todo).toContainText("Priorité haute");
  await expect(todo).toContainText("1 h 30");
  await expect(todo).toContainText("0/1 étapes");

  // changer de colonne : glisser-déposer sur PC, menu sur téléphone
  const card = todo.locator("article").first();
  if (await card.getByRole("combobox").isVisible()) await card.getByRole("combobox").selectOption("en_cours");
  else await card.dragTo(page.getByRole("region", { name: /^En cours/ }));
  await expect(page.getByRole("region", { name: /^En cours/ })).toContainText("TP VLAN");

  await page.getByRole("button", { name: "Calendrier" }).click();
  await expect(page.getByText("Réseaux · TP VLAN").first()).toBeVisible();
});

test("examen avec révision espacée, agenda des révisions", async ({ page }) => {
  await page.goto("#/ecole/examens");
  await page.getByLabel("Matière").fill("Systèmes");
  await page.getByLabel("Date de l'examen").fill(iso(12));
  await page.getByLabel("Coefficient").fill("3");
  await page.getByLabel("Chapitres (un par ligne)").fill("Active Directory\nGPO");
  await page.getByRole("button", { name: "Planifier" }).click();
  const card = page.getByRole("region", { name: "Examen de Systèmes" });
  await expect(card).toContainText("coef. 3");
  await expect(card).toContainText("J-12");
  await expect(card.getByText("Relecture").first()).toBeVisible();

  await page.getByRole("tab", { name: "Révisions" }).click();
  await expect(page.getByRole("tabpanel")).toContainText("Systèmes");
  await expect(page.getByRole("tabpanel")).toContainText("relire");
});

test("notes : moyenne, objectif et note nécessaire", async ({ page }) => {
  await page.goto("#/ecole/notes");
  const form = page.getByRole("form", { name: "Ajouter une note" });
  for (const [v, c] of [["10", "1"], ["16", "2"]]) {
    await form.getByLabel("Matière").fill("Maths");
    await form.getByLabel("Note", { exact: true }).fill(v);
    await form.getByLabel("Coef.").fill(c);
    await form.getByRole("button", { name: "+ Note" }).click();
  }
  const maths = page.getByRole("region", { name: "Notes de Maths" });
  await expect(maths).toContainText("14");
  await maths.getByLabel("Objectif").fill("15");
  await maths.getByLabel("Objectif").blur();
  await expect(maths).toContainText("il te faut 18 / 20"); // (15*4 - 42) / 1
});

test("accessibilité de la page École", async ({ page }) => {
  for (const tab of ["devoirs", "examens", "revisions", "notes"]) {
    await page.goto(`#/ecole/${tab}`);
    await page.waitForTimeout(200);
    const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
    expect(r.violations.map((v) => `${tab}: ${v.id} ${v.nodes[0]?.target}`)).toEqual([]);
  }
});
