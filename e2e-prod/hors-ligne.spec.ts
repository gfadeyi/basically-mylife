import { test, expect } from "@playwright/test";

test("dès la première visite : rechargement hors ligne et tous les modules ouvrables, même jamais ouverts", async ({ page, context }) => {
  await page.goto("#/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  // service worker aux commandes, puis préchargement et mise en cache terminés
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller), { timeout: 15_000 }).toBe(true);
  await expect.poll(() => page.evaluate(async () => {
    const c = await caches.open((await caches.keys())[0]);
    return (await c.keys()).filter((r) => /Page-[\w-]+\.js$/.test(r.url)).length;
  }), { timeout: 20_000 }).toBe(4);

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  for (const [h, nom] of [["#/career", "Carrière"], ["#/sport", "Sport"], ["#/ecole", "École"], ["#/productivity", "Productivité"]]) {
    await page.evaluate((x) => { location.hash = x; }, h);
    await expect(page.getByRole("tablist", { name: nom })).toBeVisible();
  }
  await context.setOffline(false);
});
