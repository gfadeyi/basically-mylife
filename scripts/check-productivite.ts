import assert from "node:assert/strict";
import { bilanSemaine, libelleRepetition, lundi, prochaine, trier } from "../src/modules/productivity/taches.ts";

// 2026-12-08 est un mardi
assert.equal(prochaine("2026-12-08", { every: "day" }), "2026-12-09");
assert.equal(prochaine("2026-12-11", { every: "weekdays" }), "2026-12-14"); // vendredi -> lundi
assert.equal(prochaine("2026-12-08", { every: "week", days: [1, 4] }), "2026-12-10"); // mardi -> jeudi
assert.equal(prochaine("2026-12-10", { every: "week", days: [1, 4] }), "2026-12-14"); // jeudi -> lundi
assert.equal(prochaine("2026-12-08", { every: "week", days: [] }), "2026-12-15");
assert.equal(prochaine("2026-01-31", { every: "month" }), "2026-02-28");
assert.equal(prochaine("2024-02-29", { every: "year" }), "2025-02-28");
assert.equal(prochaine("2026-12-08", { every: "ndays", n: 3 }), "2026-12-11");
// tâche en retard : pas de rattrapage, la suivante est après aujourd'hui
assert.equal(prochaine("2026-12-01", { every: "day" }, "2026-12-08"), "2026-12-09");
assert.equal(prochaine("2026-12-01", { every: "ndays", n: 3 }, "2026-12-08"), "2026-12-10");
assert.equal(prochaine("2026-10-15", { every: "month" }, "2026-12-08"), "2026-12-15");
assert.equal(libelleRepetition({ every: "week", days: [0, 1] }), "Chaque lun., dim.");

const ts = [
  { done: 1, day: "2026-12-07", order: 1 },
  { done: 0, day: "2026-12-07", order: 2 },
  { done: 0, day: "2026-12-08", order: 3, priority: 1 },
  { done: 1, day: "2026-12-09", order: 4, priority: 3 },
  { done: 1, day: "2026-12-14", order: 5 },
] as const;
assert.deepEqual(trier([...ts]).map((t) => t.order), [3, 2, 4, 1, 5]);
assert.equal(lundi("2026-12-13"), "2026-12-07");
const b = bilanSemaine([...ts], "2026-12-07");
assert.equal(b.total, 4); assert.equal(b.faites, 2); assert.equal(b.taux, 50); assert.equal(b.meilleurJour, 0);
// semaine en cours (mardi 8) : la tâche future non faite ne compte pas, une tâche faite en avance oui
const c = bilanSemaine([...ts, { done: 0, day: "2026-12-11", order: 9 }], "2026-12-07", "2026-12-08");
assert.equal(c.total, 4); assert.equal(c.restantes.length, 2);
// tâche de lundi faite mercredi : comptée mercredi
const mer = new Date("2026-12-09T15:00:00").getTime();
assert.deepEqual(bilanSemaine([{ done: 1, day: "2026-12-07", order: 1, doneAt: mer }], "2026-12-07").parJour, [0, 0, 1, 0, 0, 0, 0]);
console.log("check-productivite : OK");

{
  const { serie, meilleureSerie, taux, avancement, rythme } = await import("../src/modules/productivity/vie.ts");
  const f = new Set(["2026-12-05", "2026-12-06", "2026-12-07"]); // sam, dim, lun
  assert.equal(serie(f, "2026-12-08", []), 3); // aujourd'hui pas coché : série gardée
  assert.equal(serie(f, "2026-12-09", []), 0); // mardi 8 manqué
  assert.equal(serie(new Set(["2026-12-04", "2026-12-07"]), "2026-12-08", [1, 2, 3, 4, 5]), 2); // week-end non prévu
  assert.equal(serie(f, "2026-12-08", [], "2026-12-06"), 2); // pas avant la création
  assert.equal(meilleureSerie(new Set(["2026-12-01", "2026-12-02", "2026-12-04", "2026-12-05", "2026-12-06"]), []), 3);
  assert.equal(meilleureSerie(new Set(["2026-12-04", "2026-12-07", "2026-12-08"]), [1, 2, 3, 4, 5]), 3);
  assert.equal(taux(f, "2026-12-08", [], 4), 100); // 5,6,7 prévus et faits, aujourd'hui ignoré
  assert.equal(taux(f, "2026-12-09", [], 5), 75);
  assert.equal(taux(new Set(), "2026-12-08", [], 30, "2026-12-08"), null); // créée aujourd'hui, rien à juger
  assert.equal(avancement({ year: 2026, title: "Lire", target: 20, progress: 5 }), 0.25);
  assert.equal(avancement({ year: 2026, title: "Site", steps: [{ text: "a", done: true }, { text: "b", done: false }] }), 0.5);
  assert.equal(rythme({ year: 2026, title: "Lire", target: 10, progress: 2 }, "2026-12-08"), "retard");
  assert.equal(rythme({ year: 2026, title: "Lire", target: 10, progress: 10 }, "2026-03-01"), "fait");
  assert.equal(rythme({ year: 2026, title: "Lire", target: 10, progress: 5 }, "2026-03-01"), "avance");
  console.log("check-productivite (habitudes, objectifs) : OK");
}

{
  const { parseMontant, bilanMois, enveloppe, historique, versCsv } = await import("../src/modules/productivity/budget.ts");
  assert.equal(parseMontant("12,50"), 1250); assert.equal(parseMontant("1 200,5 €"), 120050); assert.equal(parseMontant("-3"), -300);
  assert.equal(parseMontant("0.1"), 10); assert.equal(parseMontant("abc"), null); assert.equal(parseMontant("1,234"), null);
  assert.equal(parseMontant("12€50"), null); assert.equal(parseMontant("12 50"), null); assert.equal(parseMontant("12 €"), 1200);
  assert.equal(parseMontant("€ 7,5"), 750); assert.equal(parseMontant("12 345 678,9"), 1234567890);
  const ops = [
    { date: "2026-12-01", cents: 120000, category: "revenus", label: "Salaire" },
    { date: "2026-12-02", cents: -4550, category: "courses", label: "Supermarché" },
    { date: "2026-12-05", cents: -2000, category: "courses", label: "Marché \"bio\"" },
    { date: "2026-12-06", cents: -1500, category: "sorties", label: "Ciné" },
    { date: "2026-11-20", cents: -9999, category: "courses", label: "Novembre" },
  ];
  const b = bilanMois(ops, "2026-12");
  assert.equal(b.revenus, 120000); assert.equal(b.depenses, 8050); assert.equal(b.solde, 111950);
  assert.deepEqual(b.parCategorie, [{ category: "courses", cents: 6550 }, { category: "sorties", cents: 1500 }]);
  const e = enveloppe(ops, "2026-12", { category: "courses", cents: 6000 });
  assert.equal(e.depense, 6550); assert.equal(e.reste, -550); assert.equal(e.depassee, true);
  assert.deepEqual(historique(ops, "2027-01", 3).map((h) => h.depenses), [9999, 8050, 0]);
  const csv = versCsv(ops);
  assert.ok(csv.startsWith("Date;Libellé;Catégorie;Montant\r\n2026-11-20;"));
  assert.ok(csv.includes('"Marché ""bio"""') && csv.includes(";-45,50"));
  assert.ok(versCsv([{ date: "2026-12-01", cents: -100, category: "autre", label: "=HYPERLINK(1)" }]).includes(`"'=HYPERLINK(1)"`));
  console.log("check-productivite (budget) : OK");
}
