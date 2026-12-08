import assert from "node:assert/strict";
import { decrire, ilYa, lireLieux, lirePrevision, perimee, urlPrevision, urlRecherche } from "../src/modules/infos/meteo.ts";

assert.deepEqual(decrire(0), { label: "Ciel dégagé", emoji: "☀️" });
assert.equal(decrire(63).label, "Pluie"); assert.equal(decrire(999).label, "Temps inconnu");
assert.match(urlPrevision({ latitude: 48.85661, longitude: 2.35222 }), /latitude=48\.857&longitude=2\.352&current=/);
assert.equal(urlRecherche(" Saint-Denis "), "https://geocoding-api.open-meteo.com/v1/search?name=Saint-Denis&count=5&language=fr&format=json");
const p = lirePrevision({
  current: { temperature_2m: 7.6, apparent_temperature: 4.2, weather_code: 3, wind_speed_10m: 14.4 },
  daily: { time: ["2026-12-08", "2026-12-09"], weather_code: [3, 61], temperature_2m_max: [9.4, 8], temperature_2m_min: [2.5, 4.1], precipitation_probability_max: [10, null] },
}, 1000);
assert.deepEqual(p, { at: 1000, temp: 8, ressenti: 4, code: 3, vent: 14, jours: [
  { date: "2026-12-08", code: 3, min: 3, max: 9, pluie: 10 }, { date: "2026-12-09", code: 61, min: 4, max: 8, pluie: undefined }] });
assert.throws(() => lirePrevision({ error: true }), /inattendue/);
assert.deepEqual(lireLieux({ results: [{ name: "Paris", admin1: "Île-de-France", country: "France", latitude: 48.85, longitude: 2.35, id: 1 }, { name: "Sans coordonnées" }] }),
  [{ name: "Paris", admin: "Île-de-France", country: "France", latitude: 48.85, longitude: 2.35 }]);
assert.deepEqual(lireLieux({}), []);
assert.ok(perimee(null, 0)); assert.ok(!perimee(p, 1000 + 29 * 60_000)); assert.ok(perimee(p, 1000 + 31 * 60_000));
assert.equal(ilYa(0, 30_000), "à l'instant"); assert.equal(ilYa(0, 5 * 60_000), "il y a 5 min"); assert.equal(ilYa(0, 125 * 60_000), "il y a 2 h");
console.log("check-infos : OK");

{
  const { reference, urlPassages, lirePassages } = await import("../src/modules/infos/transports.ts");
  assert.equal(reference(" 473921 "), "STIF:StopArea:SP:473921:");
  assert.equal(reference("STIF:StopPoint:Q:22101:"), "STIF:StopPoint:Q:22101:");
  assert.equal(reference("Châtelet"), null); assert.equal(reference("STIF:StopArea:SP:47:"), null);
  assert.equal(urlPassages("STIF:StopArea:SP:473921:"), "https://prim.iledefrance-mobilites.fr/marketplace/stop-monitoring?MonitoringRef=STIF%3AStopArea%3ASP%3A473921%3A");
  const now = Date.parse("2026-12-08T09:00:00Z");
  const visit = (line: string, dest: string, iso: string, status?: string) => ({ MonitoredVehicleJourney: {
    LineRef: { value: `STIF:Line::${line}:` }, DestinationName: [{ value: dest }],
    MonitoredCall: { ExpectedDepartureTime: iso, ...(status ? { DepartureStatus: status } : {}) } } });
  const rep = { Siri: { ServiceDelivery: { StopMonitoringDelivery: [{ MonitoredStopVisit: [
    visit("C01742", "Saint-Rémy", "2026-12-08T09:12:30Z"),
    visit("C01742", "Massy", "2026-12-08T09:03:59Z", "delayed"),
    visit("C01742", "Parti", "2026-12-08T08:58:00Z"),
    { MonitoredVehicleJourney: { MonitoredCall: {} } },
  ] }] } } };
  const p = lirePassages(rep, now);
  assert.deepEqual(p.map((x) => [x.ligne, x.destination, x.minutes, x.statut]), [["C01742", "Massy", 3, "delayed"], ["C01742", "Saint-Rémy", 12, undefined]]);
  assert.throws(() => lirePassages({ erreur: 1 }), /inattendue/);
  assert.deepEqual(lirePassages({ Siri: { ServiceDelivery: { StopMonitoringDelivery: [{ MonitoredStopVisit: [] }] } } }), []);
  console.log("check-infos (transports) : OK");
}
{
  const { lirePrevision } = await import("../src/modules/infos/meteo.ts");
  const p = lirePrevision({ current: { temperature_2m: 5 }, daily: { time: ["2026-12-08", "2026-12-09"], temperature_2m_min: [null, 1], temperature_2m_max: [4, 6] } });
  assert.deepEqual(p.jours.map((j) => j.date), ["2026-12-09"]);
}
