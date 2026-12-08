import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { readFileSync } from "node:fs";

const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
const json = (body: unknown) => ({ status: 200, headers: { ...CORS, "content-type": "application/json" }, body: JSON.stringify(body) });

async function simuler(page: Page) {
  let previsions = 0;
  await page.route("https://geocoding-api.open-meteo.com/**", (r) => r.fulfill(json({ results: [
    { name: "Lyon", admin1: "Auvergne-Rhône-Alpes", country: "France", latitude: 45.75, longitude: 4.85 },
    { name: "Lyon", admin1: "Mississippi", country: "États-Unis", latitude: 34.2, longitude: -90.5 } ] })));
  await page.route("https://api.open-meteo.com/**", (r) => { previsions++; return r.fulfill(json({
    current: { temperature_2m: 6.4, apparent_temperature: 3.1, weather_code: 61, wind_speed_10m: 20 },
    // à partir d'aujourd'hui (date locale) : la tuile masque les jours passés
    daily: { time: [0, 1, 2, 3, 4].map((i) => { const d = new Date(); d.setDate(d.getDate() + i); return d.toLocaleDateString("sv-SE"); }), weather_code: [61, 3, 0, 71, 95],
      temperature_2m_max: [8, 9, 10, 2, 7], temperature_2m_min: [3, 4, 1, -2, 5], precipitation_probability_max: [80, 20, 0, 60, 90] } })); });
  return () => previsions;
}

test("météo : choix de la ville, prévisions, cache au rechargement", async ({ page }) => {
  const appels = await simuler(page);
  await page.goto("#/infos");
  const t = page.getByRole("region", { name: /Météo/ });
  await expect(t).toContainText("Choisis ta ville");
  await t.getByRole("textbox", { name: "Ville" }).fill("Lyon");
  await t.getByRole("button", { name: "Chercher" }).click();
  await t.getByRole("list", { name: "Villes trouvées" }).getByRole("button").first().click();
  await expect(t).toContainText("6°");
  await expect(t).toContainText("Pluie · ressenti 3° · vent 20 km/h");
  await expect(t.getByRole("list", { name: "Prévisions sur 5 jours" }).getByRole("listitem")).toHaveCount(5);
  await expect(t).toContainText("Lyon · à l'instant");
  expect(appels()).toBe(1);
  await page.reload(); // prévision de moins de 30 min : affichée depuis le cache, pas de nouvel appel
  await expect(page.getByRole("region", { name: /Météo/ })).toContainText("6°");
  expect(appels()).toBe(1);
});

test("météo : ville introuvable, puis service en panne", async ({ page }) => {
  await page.route("https://geocoding-api.open-meteo.com/**", (r) => r.fulfill(json({})));
  await page.goto("#/infos");
  const t = page.getByRole("region", { name: /Météo/ });
  await t.getByRole("textbox", { name: "Ville" }).fill("Zzzz");
  await t.getByRole("button", { name: "Chercher" }).click();
  await expect(t.getByRole("alert")).toContainText("Aucune ville trouvée");
  await page.route("https://geocoding-api.open-meteo.com/**", (r) => r.fulfill({ status: 500, headers: CORS, body: "" }));
  await t.getByRole("button", { name: "Chercher" }).click();
  await expect(t.getByRole("alert")).toContainText("Recherche impossible");
});

test("transports : réglage, passages triés, clé gardée hors de la synchro et de l'export", async ({ page }) => {
  let cleRecue = "";
  await page.route("https://prim.iledefrance-mobilites.fr/**", async (r) => {
    if (r.request().method() === "OPTIONS") return r.fulfill({ status: 204, headers: CORS });
    cleRecue = (await r.request().allHeaders()).apikey ?? "";
    expect(r.request().url()).toContain("MonitoringRef=STIF%3AStopArea%3ASP%3A473921%3A");
    const dans = (m: number) => new Date(Date.now() + m * 60_000 + 20_000).toISOString();
    return r.fulfill(json({ Siri: { ServiceDelivery: { StopMonitoringDelivery: [{ MonitoredStopVisit: [
      { MonitoredVehicleJourney: { LineRef: { value: "STIF:Line::C01742:" }, PublishedLineName: [{ value: "RER B" }], DestinationName: [{ value: "Saint-Rémy" }], MonitoredCall: { ExpectedDepartureTime: dans(9) } } },
      { MonitoredVehicleJourney: { LineRef: { value: "STIF:Line::C01742:" }, PublishedLineName: [{ value: "RER B" }], DestinationName: [{ value: "Massy" }], MonitoredCall: { ExpectedDepartureTime: dans(2), DepartureStatus: "delayed" } } },
    ] }] } } }));
  });
  await page.goto("#/infos");
  const t = page.getByRole("region", { name: /Prochains passages/ });
  const f = t.getByRole("form", { name: "Réglage des transports" });
  await f.getByLabel("Numéro de la zone d'arrêt").fill("Châtelet");
  await f.getByLabel("Clé API PRIM").fill("cle-de-test-123");
  await f.getByRole("button", { name: "Enregistrer" }).click();
  await expect(f.getByRole("alert")).toContainText("Numéro d'arrêt illisible");
  await f.getByLabel("Nom de l'arrêt (pour toi)").fill("Ma gare");
  await f.getByLabel("Numéro de la zone d'arrêt").fill("473921");
  await f.getByRole("button", { name: "Enregistrer" }).click();

  const l = t.getByRole("list", { name: "Prochains passages à Ma gare" });
  await expect(l.getByRole("listitem").first()).toContainText(/RER B\s*Massy\s*\(retardé\)\s*2 min/);
  await expect(l.getByRole("listitem").nth(1)).toContainText("9 min");
  expect(cleRecue).toBe("cle-de-test-123");

  // la clé n'est ni en base (synchronisée) ni dans l'export
  await page.goto("#/donnees");
  const dl = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exporter mes données" }).click();
  const contenu = readFileSync((await (await dl).path())!, "utf-8");
  expect(contenu).toContain("STIF:StopArea:SP:473921:");
  expect(contenu).not.toContain("cle-de-test-123");
});

test("météo : hors ligne sans prévision en cache, message clair", async ({ page, context }) => {
  const appels = await simuler(page);
  await page.goto("#/infos");
  const t = page.getByRole("region", { name: /Météo/ });
  await t.getByRole("textbox", { name: "Ville" }).waitFor();
  await context.setOffline(true);
  await t.getByRole("textbox", { name: "Ville" }).fill("Lyon");
  await t.getByRole("button", { name: "Chercher" }).click(); // recherche simulée, réseau coupé pour la prévision
  await t.getByRole("list", { name: "Villes trouvées" }).getByRole("button").first().click();
  await expect(t).toContainText("Hors ligne : météo indisponible.");
  await expect(t).not.toContainText("Chargement");
  expect(appels()).toBe(0);
  await context.setOffline(false);
});

test("transports : un autre arrêt en échec n'affiche pas les passages du précédent", async ({ page }) => {
  let ko = false;
  await page.route("https://prim.iledefrance-mobilites.fr/**", (r) => {
    if (r.request().method() === "OPTIONS") return r.fulfill({ status: 204, headers: CORS });
    if (ko) return r.fulfill({ status: 500, headers: CORS, body: "" });
    return r.fulfill(json({ Siri: { ServiceDelivery: { StopMonitoringDelivery: [{ MonitoredStopVisit: [
      { MonitoredVehicleJourney: { PublishedLineName: [{ value: "T2" }], DestinationName: [{ value: "Pont de Bezons" }], MonitoredCall: { ExpectedDepartureTime: new Date(Date.now() + 5 * 60_000).toISOString() } } },
    ] }] } } }));
  });
  await page.goto("#/infos");
  const t = page.getByRole("region", { name: /Prochains passages/ });
  const f = t.getByRole("form", { name: "Réglage des transports" });
  await f.getByLabel("Nom de l'arrêt (pour toi)").fill("A");
  await f.getByLabel("Numéro de la zone d'arrêt").fill("473921");
  await f.getByLabel("Clé API PRIM").fill("cle");
  await f.getByRole("button", { name: "Enregistrer" }).click();
  await expect(t).toContainText("Pont de Bezons");
  ko = true;
  await t.getByRole("button", { name: "Régler" }).click();
  await f.getByLabel("Nom de l'arrêt (pour toi)").fill("B");
  await f.getByLabel("Numéro de la zone d'arrêt").fill("411407");
  await f.getByRole("button", { name: "Enregistrer" }).click();
  await expect(t).toContainText("Passages indisponibles");
  await expect(t).not.toContainText("Pont de Bezons");
});

test("transports : clé refusée", async ({ page }) => {
  await page.route("https://prim.iledefrance-mobilites.fr/**", (r) =>
    r.request().method() === "OPTIONS" ? r.fulfill({ status: 204, headers: CORS }) : r.fulfill({ status: 401, headers: CORS, body: "" }));
  await page.goto("#/infos");
  const f = page.getByRole("form", { name: "Réglage des transports" });
  await f.getByLabel("Numéro de la zone d'arrêt").fill("473921");
  await f.getByLabel("Clé API PRIM").fill("mauvaise");
  await f.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByRole("region", { name: /Prochains passages/ })).toContainText("Clé PRIM refusée");
});

test("accessibilité : infos", async ({ page }) => {
  await simuler(page);
  await page.goto("#/infos");
  await page.getByRole("region", { name: /Météo/ }).waitFor();
  // en bas de page : sur téléphone, rien ne reste sous la barre de navigation translucide (qui fausse le contraste mesuré)
  await page.getByRole("form", { name: "Réglage des transports" }).waitFor(); // page complète avant de défiler
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForFunction(() => window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2);
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" ")}`)).toEqual([]);
});
