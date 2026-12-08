import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

// Fausse API Notification : enregistre ce qui serait affiché ; permission réglable avant le chargement.
async function simuler(page: Page, permission: NotificationPermission) {
  await page.addInitScript((perm) => {
    const w = window as unknown as { __notifs: { title: string; body?: string }[]; Notification: unknown };
    w.__notifs = [];
    class Fausse { static permission: NotificationPermission = perm;
      static async requestPermission() { Fausse.permission = "granted"; return "granted" as const; }
      constructor(title: string, o?: { body?: string }) { w.__notifs.push({ title, body: o?.body }); } }
    w.Notification = Fausse;
  }, permission);
}
const notifs = (page: Page) => page.evaluate(() => (window as unknown as { __notifs: { title: string; body?: string }[] }).__notifs);

async function ajouterTache(page: Page, texte: string) {
  await page.goto("#/productivity/taches");
  await page.getByRole("button", { name: "+ Tâche" }).click();
  await page.getByRole("form", { name: "Nouvelle tâche" }).getByLabel("Tâche").fill(texte);
  await page.getByRole("button", { name: "Ajouter" }).click();
  await expect(page.getByText(texte)).toBeVisible();
}

test("résumé du jour : envoyé à l'heure choisie, une seule fois par jour", async ({ page }) => {
  await simuler(page, "granted");
  await ajouterTache(page, "Préparer l'oral");
  await page.goto("#/reglages");
  const r = page.getByRole("region", { name: "Notifications" });
  await expect(r.getByRole("status")).toHaveText("Autorisées sur cet appareil.");
  const c = r.getByRole("checkbox", { name: /Résumé du jour à/ });
  await c.click(); // case pilotée par les réglages enregistrés : on clique puis on attend
  await expect(c).toBeChecked();
  await expect(r.getByLabel("Heure du résumé du jour")).toHaveValue("08:00");
  await r.getByLabel("Heure du résumé du jour").fill("00:00"); // déjà passée : envoyé tout de suite
  await expect.poll(() => notifs(page)).toEqual([{ title: "Ta journée", body: "Productivité : 1 tâche aujourd'hui" }]);
  await page.reload();
  await expect(page.getByRole("region", { name: "Notifications" })).toBeVisible();
  await page.waitForTimeout(1500);
  expect(await notifs(page)).toEqual([]); // nouvelle page, même jour : rien de plus
});

test("résumé : aperçu à la demande, et rien de prévu", async ({ page }) => {
  await simuler(page, "granted");
  await page.goto("#/reglages");
  const r = page.getByRole("region", { name: "Notifications" });
  await r.getByRole("button", { name: "Voir le résumé maintenant" }).click();
  await expect(r.getByLabel("Aperçu du résumé")).toHaveText("Rien de prévu aujourd'hui. Bonne journée !");
  expect(await notifs(page)).toEqual([{ title: "Ta journée", body: "Rien de prévu aujourd'hui. Bonne journée !" }]);
});

test("autorisation demandée sur un geste, puis accessibilité", async ({ page }) => {
  await simuler(page, "default");
  await page.goto("#/reglages");
  const r = page.getByRole("region", { name: "Notifications" });
  await expect(r.getByRole("status")).toHaveText("Pas encore autorisées sur cet appareil.");
  await r.getByRole("button", { name: "Autoriser les notifications" }).click();
  await expect(r.getByRole("status")).toHaveText("Autorisées sur cet appareil.");
  await expect(r.getByRole("button", { name: "Autoriser les notifications" })).toHaveCount(0);
  await r.scrollIntoViewIfNeeded();
  const a = await new AxeBuilder({ page }).include('[aria-label="Notifications"]').withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(a.violations.map((v) => v.id)).toEqual([]);
});
