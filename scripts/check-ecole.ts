// Vérifie le planning de révisions (sans réseau) : node --experimental-strip-types scripts/check-ecole.ts
import assert from "node:assert/strict";
import { addDays, aRateUnCreneau, lireChapitres, planifier, type Examen } from "../src/modules/productivity/ecole/revisions.ts";

const t = "2026-12-08";
const exam = (p: Partial<Examen>): Examen => ({ subject: "Réseaux", date: addDays(t, 6), chapters: [], slots: [], ...p });
const chaps = (s: { chapters: string[] }[]) => s.flatMap((x) => x.chapters);

// 3 chapitres, 6 jours libres (aujourd'hui -> veille) : un créneau par chapitre, étalés, tous avant l'examen
const e1 = exam({ chapters: ["VLAN", "Routage", "DHCP"] });
const s1 = planifier(e1, t);
assert.deepEqual(chaps(s1), ["VLAN", "Routage", "DHCP"]);
assert.deepEqual(s1.map((s) => s.date), [t, addDays(t, 2), addDays(t, 4)]);
assert.ok(s1.every((s) => s.date >= t && s.date < e1.date));
// 5 chapitres, 2 jours : plusieurs chapitres par jour, rien ne se perd
const e2 = exam({ date: addDays(t, 2), chapters: ["A", "B", "C", "D", "E"] });
const s2 = planifier(e2, t);
assert.equal(s2.length, 2);
assert.deepEqual(chaps(s2).sort(), ["A", "B", "C", "D", "E"]);
assert.ok(s2.every((s) => s.date < e2.date));

// créneau raté (hier, pas coché) : détecté, puis replanifié à partir d'aujourd'hui ; les créneaux cochés restent
const e3 = exam({ chapters: ["VLAN", "Routage", "DHCP"], slots: [
  { date: addDays(t, -2), chapters: ["VLAN"], done: true },
  { date: addDays(t, -1), chapters: ["Routage"], done: false },
  { date: addDays(t, 3), chapters: ["DHCP"], done: false },
] });
assert.ok(aRateUnCreneau(e3, t));
const s3 = planifier(e3, t);
assert.deepEqual(s3[0], e3.slots[0]);
assert.deepEqual(chaps(s3.slice(1)), ["Routage", "DHCP"]);
assert.ok(s3.slice(1).every((s) => !s.done && s.date >= t && s.date < e3.date));
assert.ok(!aRateUnCreneau({ ...e3, slots: s3 }, t));

// examen aujourd'hui : plus de place, le planning ne bouge pas (et pas d'alerte de replanification)
const e4 = exam({ date: t, chapters: ["X"], slots: [{ date: addDays(t, -1), chapters: ["X"], done: false }] });
assert.deepEqual(planifier(e4, t), e4.slots);
assert.ok(!aRateUnCreneau(e4, t));
// tout révisé : il ne reste que les créneaux cochés
assert.deepEqual(planifier({ ...e3, slots: [{ date: addDays(t, -2), chapters: ["VLAN", "Routage", "DHCP"], done: true }] }, t).length, 1);
// passage de mois
assert.equal(addDays("2026-12-30", 3), "2027-01-02");
assert.deepEqual(lireChapitres(" VLAN \n\n Routage\n"), ["VLAN", "Routage"]);

console.log("check-ecole : OK");
