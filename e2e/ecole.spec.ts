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
  for (const tab of ["devoirs", "examens", "revisions", "notes", "etude", "edt", "alternance", "absences", "projets"]) {
    await page.goto(`#/ecole/${tab}`);
    await page.waitForTimeout(200);
    const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
    expect(r.violations.map((v) => `${tab}: ${v.id} ${v.nodes[0]?.target}`)).toEqual([]);
  }
});

test("emploi du temps : import .ics, cours manuel, alternance affichée partout", async ({ page }) => {
  const d = (n: number) => new Date(Date.now() + n * 86_400_000);
  const ics = (x: Date) => `${x.getFullYear()}${String(x.getMonth() + 1).padStart(2, "0")}${String(x.getDate()).padStart(2, "0")}`;
  const today = d(0);
  await page.goto("#/ecole/edt");
  await page.locator('input[type="file"]').setInputFiles({
    name: "edt.ics", mimeType: "text/calendar",
    buffer: Buffer.from(["BEGIN:VCALENDAR", "BEGIN:VEVENT", "UID:x1", "SUMMARY:Cybersécurité", "LOCATION:B12", `DTSTART:${ics(today)}T235800`, `DTEND:${ics(today)}T235900`, "RRULE:FREQ=WEEKLY;COUNT=2", "END:VEVENT", "END:VCALENDAR"].join("\r\n")),
  });
  await expect(page.getByRole("status")).toContainText("2 cours importés");
  await expect(page.getByText("Cybersécurité").first()).toBeVisible();

  await page.getByRole("button", { name: "+ Cours" }).click();
  const form = page.getByRole("form", { name: "Ajouter un cours" });
  await form.getByLabel("Cours").fill("Anglais");
  await form.getByLabel("Début").fill("23:00");
  await form.getByLabel("Fin").fill("23:30");
  await form.getByRole("button", { name: "Ajouter" }).click();
  await expect(page.getByText("Anglais").first()).toBeVisible();

  // alternance : tous les jours « Entreprise » -> pastille dans l'en-tête et sur l'accueil
  await page.getByRole("tab", { name: "Alternance" }).click();
  await page.getByRole("button", { name: "Enregistrer ce rythme" }).click();
  for (const j of ["lun", "mar", "mer", "jeu", "ven", "sam", "dim"]) await page.getByLabel(`Lieu du ${j}`).selectOption("entreprise");
  await expect(page.getByRole("link", { name: "Aujourd'hui : Entreprise" })).toBeVisible();
  await page.goto("#/sport");
  await expect(page.getByRole("link", { name: "Aujourd'hui : Entreprise" })).toBeVisible();
  await page.goto("#/");
  const tile = page.getByRole("region", { name: /Cours du jour/ });
  await expect(tile).toContainText("Entreprise");
  await expect(tile).toContainText("Cybersécurité");
});

test("absences et projets de groupe", async ({ page }) => {
  await page.goto("#/ecole/absences");
  const f = page.getByRole("form", { name: "Ajouter une absence ou un retard" });
  await f.getByLabel("Heures").fill("3,5");
  await f.getByRole("button", { name: "+ Ajouter" }).click();
  await expect(page.getByText("Dont non justifiées").locator("..")).toContainText("3,5");
  await page.getByRole("listitem").getByLabel("Justifiée").click();
  await expect(page.getByText("Dont non justifiées").locator("..")).toContainText("0");

  await page.goto("#/ecole/projets");
  await page.getByLabel("Nom du nouveau projet").fill("Projet GLPI");
  await page.getByRole("button", { name: "+ Projet" }).click();
  const p = page.getByRole("region", { name: "Projet Projet GLPI" });
  await p.getByLabel("Ajouter un membre à Projet GLPI").fill("Inès");
  await p.getByLabel("Ajouter un membre à Projet GLPI").press("Enter");
  await p.getByLabel("Nouvelle tâche pour Projet GLPI").fill("Installer le serveur");
  await p.getByLabel("Attribuer à").selectOption("Inès");
  await p.getByLabel("Nouvelle tâche pour Projet GLPI").press("Enter");
  await expect(p).toContainText("0/1 tâches");
  await p.getByLabel("Tâche faite : Installer le serveur").click();
  await expect(p).toContainText("1/1 tâches");
});

test("étude : Pomodoro compté par matière, fiches et quiz, notes de cours en Markdown", async ({ page }) => {
  await page.goto("#/ecole/etude");
  // Pomodoro : on démarre puis on avance l'horloge du minuteur pour simuler une séance finie
  await page.getByRole("button", { name: "Pomodoro" }).click();
  await page.getByLabel("Matière").fill("Réseaux");
  await page.getByRole("button", { name: "Démarrer" }).click();
  await expect(page.getByRole("timer")).toBeVisible();
  await page.evaluate(() => {
    const m = JSON.parse(localStorage.getItem("ecole.pomodoro")!);
    m.startedAt -= 25 * 60_000; m.endsAt = Date.now() - 1000;
    localStorage.setItem("ecole.pomodoro", JSON.stringify(m));
  });
  await page.reload();
  await expect(page.getByRole("region", { name: "Temps révisé" })).toContainText("Réseaux");
  await expect(page.getByRole("region", { name: "Temps révisé" })).toContainText("25 min");
  await expect(page.getByRole("region", { name: "Minuteur" })).toContainText("Pause");

  // fiches + quiz
  await page.getByRole("button", { name: "Fiches" }).click();
  const f = page.getByRole("form", { name: "Nouvelle fiche" });
  for (const [q, a] of [["Port SSH ?", "22"], ["Port HTTPS ?", "443"]]) {
    await f.getByLabel("Matière").fill("Réseaux");
    await f.getByLabel("Question").fill(q);
    await f.getByLabel("Réponse").fill(a);
    await f.getByRole("button", { name: "+ Fiche" }).click();
  }
  await page.getByRole("button", { name: "Réviser 2 fiches" }).click();
  await page.getByRole("button", { name: "Voir la réponse" }).click();
  await page.getByRole("button", { name: "Je savais" }).click();
  await page.getByRole("button", { name: "Voir la réponse" }).click();
  await page.getByRole("button", { name: "À revoir" }).click();
  await expect(page.getByRole("region", { name: "Résultat du quiz" })).toContainText("1/2");
  await page.getByRole("button", { name: "Terminer" }).click();
  await expect(page.getByText("boîte 2/5")).toBeVisible();
  await expect(page.getByText("boîte 1/5")).toBeVisible();

  // notes de cours : Markdown rendu sans HTML brut
  await page.getByRole("button", { name: "Notes de cours" }).click();
  await page.getByRole("button", { name: "+ Note" }).click();
  await page.getByLabel("Titre").fill("VLAN");
  await page.getByLabel("Contenu en Markdown").fill("# Les VLAN\n- **802.1Q**\n<img src=x onerror=alert(1)>\n\n```python\ndef f(): return 42\n```");
  await page.getByRole("button", { name: "Aperçu" }).click();
  const art = page.getByRole("region", { name: "Note de cours" }).locator("article");
  await expect(art.getByRole("heading", { name: "Les VLAN" })).toBeVisible();
  await expect(art.locator("strong")).toHaveText("802.1Q");
  await expect(art.locator("img")).toHaveCount(0);
  await expect(art.locator("pre .text-violet").first()).toHaveText("def");
  await page.reload();
  await page.getByRole("button", { name: /VLAN/ }).click();
  await expect(page.getByRole("region", { name: "Note de cours" }).getByRole("heading", { name: "Les VLAN" })).toBeVisible();
});
