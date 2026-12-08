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
