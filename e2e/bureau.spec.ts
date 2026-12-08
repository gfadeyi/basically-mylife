import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("navigateur : pas de réglage PC", async ({ page }) => {
  await page.goto("#/reglages");
  await expect(page.getByRole("heading", { name: "Apparence" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Appli PC" })).toHaveCount(0);
});

test.describe("appli PC (pont Tauri simulé)", () => {
// Simule l'appli PC : un faux pont Tauri (invoke + rappels) dans la page, avant le chargement de l'appli.
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as Record<string, unknown>;
    const rappels = new Map<number, (x: unknown) => void>();
    let n = 1, auto = false;
    const ecoutes: { event: string; handler: number }[] = [];
    w.__fermeture = [];
    w.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener: () => {} };
    w.__TAURI_INTERNALS__ = {
      metadata: { currentWindow: { label: "main" }, currentWebview: { windowLabel: "main", label: "main" } },
      transformCallback: (cb: (x: unknown) => void) => { const id = n++; rappels.set(id, cb); return id; },
      unregisterCallback: (id: number) => rappels.delete(id),
      invoke: async (cmd: string, args: Record<string, unknown>) => {
        if (cmd === "plugin:event|listen") { ecoutes.push({ event: String(args.event), handler: Number(args.handler) }); return n++; }
        if (cmd === "plugin:autostart|is_enabled") return auto;
        if (cmd === "plugin:autostart|enable") { auto = true; return null; }
        if (cmd === "plugin:autostart|disable") { auto = false; return null; }
        if (cmd === "regler_fermeture") { (window as unknown as { __fermeture: unknown[] }).__fermeture.push(args.barre); return null; }
        if (cmd === "raccourci_global") return "__raccourci" in window ? (window as unknown as { __raccourci: null }).__raccourci : "Win+Alt+J";
        return null; // mises à jour, etc. : rien
      },
    };
    // ce que ferait Rust (raccourci global, menu de la barre système)
    w.__emettre = (event: string) => { for (const e of ecoutes) if (e.event === event) rappels.get(e.handler)?.({ event, id: 1, payload: null }); };
    w.__auto = () => auto;
  });
});

test("raccourci global : l'événement « palette » ouvre la recherche", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect.poll(async () => {
    await page.evaluate(() => (window as unknown as { __emettre: (e: string) => void }).__emettre("palette"));
    return page.getByRole("combobox").count();
  }).toBeGreaterThan(0);
  // deux émissions de suite : la recherche reste ouverte (pas de bascule)
  await page.evaluate(() => (window as unknown as { __emettre: (e: string) => void }).__emettre("palette"));
  await expect(page.getByRole("combobox")).toBeVisible();
});

test("réglages : lancer avec Windows", async ({ page }) => {
  await page.goto("#/reglages");
  const c = page.getByRole("switch", { name: /Lancer avec Windows/ });
  await expect(c).toBeEnabled();
  await expect(c).not.toBeChecked();
  await expect(page.getByRole("region", { name: "Appli PC" })).toContainText("Win + Alt + J, depuis n'importe quelle appli");
  await c.click(); // case pilotée par la réponse du système : on clique puis on attend l'état
  await expect(c).toBeChecked();
  expect(await page.evaluate(() => (window as unknown as { __auto: () => boolean }).__auto())).toBe(true);
  await c.click();
  await expect(c).not.toBeChecked();
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForFunction(() => window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2);
  const r = await new AxeBuilder({ page }).include('[aria-label="Appli PC"]').withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(r.violations.map((v) => v.id)).toEqual([]);
});

test("raccourci pris par une autre appli : Paramètres le dit", async ({ page }) => {
  await page.addInitScript(() => { (window as unknown as { __raccourci: null }).__raccourci = null; });
  await page.goto("#/reglages");
  const r = page.getByRole("region", { name: "Appli PC" });
  await expect(r).toContainText("Raccourci global indisponible");
  await expect(r).not.toContainText("depuis n'importe quelle appli");
});

test("fermer la fenêtre : dans la barre système par défaut, ou quitter ; propre à cet ordinateur", async ({ page }) => {
  await page.goto("#/parametres/notifications");
  const f = page.getByRole("switch", { name: /Fermer la fenêtre la range dans la barre système/ });
  await expect(f).toBeChecked();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __fermeture: unknown[] }).__fermeture)).toEqual([true]); // appliqué au démarrage
  await f.click();
  await expect(f).not.toBeChecked();
  expect(await page.evaluate(() => localStorage.getItem("bml:fermer-barre"))).toBe("0");
  await page.reload();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __fermeture: unknown[] }).__fermeture)).toEqual([false]);
  await expect(page.getByRole("switch", { name: /Fermer la fenêtre/ })).not.toBeChecked();
});
});
