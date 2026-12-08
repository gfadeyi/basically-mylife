// Vérifie les calculs et l'import du module Sport : node --experimental-strip-types scripts/check-sport.ts
import assert from "node:assert/strict";
import {
  deloadAdvice, e1rm, exportLog, nextLoad, pct1rm, platesFor, warmupSets, workLoad, type Log, type LogExercise,
} from "../src/modules/sport/model.ts";
import { parseProgram, parseRest, parseWeekday } from "../src/modules/sport/importer.ts";
import { TEMPLATES } from "../src/modules/sport/templates.ts";

const near = (a: number, b: number, tol = 0.6) => assert.ok(Math.abs(a - b) <= tol, `${a} ≉ ${b}`);

// Table RPE : 5 reps à RPE 8 = 81,1 % ; demi-RPE interpolé
near(pct1rm(5, 8) * 100, 81.1, 0.01);
near(pct1rm(1, 9.5) * 100, (100 + 95.5) / 2, 0.01);
// 100 kg x 5 @ RPE 8 -> ~123 kg ; charge pour 8 reps @ 8 arrondie au 2,5 inférieur
near(e1rm(100, 5, 8), 123.3, 1);
assert.equal(workLoad(123.3, 8, 8) % 2.5, 0);
assert.equal(e1rm(0, 5), 0);

// Montée en charge : barre, puis paliers au 5 kg, tous sous la charge de travail, sans doublon
const w = warmupSets(100);
assert.deepEqual(w.map((s) => s.load), [20, 40, 60, 75]);
assert.ok(warmupSets(140, 150).some((s) => s.load === 125)); // 90 % si travail > 85 % du 1RM
assert.deepEqual(warmupSets(20), []);

// Charge suivante selon le ressenti
const ex = (feeling: "facile" | "ok" | "dur" | "echec", reps = 8, name = "Développé couché"): LogExercise => ({
  name, target: { sets: 2, reps: "8", load: 60, rpe: 8 },
  sets: [{ load: 60, reps, done: true, feeling }, { load: 60, reps, done: true, feeling }],
});
assert.equal(nextLoad(ex("facile")).load, 65); // gros mouvement, 2 points sous la cible
assert.equal(nextLoad(ex("facile", 8, "Curl barre")).load, 62.5);
assert.equal(nextLoad(ex("ok")).load, 62.5); // 7,5 : dans la cible
assert.equal(nextLoad(ex("dur")).load, 60); // 9 : un point au-dessus
assert.equal(nextLoad(ex("echec")).load, 57.5); // −5 % arrondi
assert.equal(nextLoad(ex("ok", 6)).load, 57.5); // reps manquées
assert.equal(nextLoad({ name: "X", sets: [] }).reason.startsWith("Pas de série"), true);

// Deload : 3 séances en baisse + même charge plus dure + 2 nuits courtes -> deload
const log = (day: string, load: number, reps: number, feeling: "facile" | "dur", sleep?: number): Log => ({
  day, name: "Push", startedAt: 0, sleep,
  exercises: [{ name: "Développé couché", sets: [{ load, reps, done: true, feeling }] }],
});
const logs = [log("2026-12-07", 80, 5, "dur", 5), log("2026-12-05", 80, 6, "facile", 5.5), log("2026-12-03", 80, 7, "facile")];
const adv = deloadAdvice(logs, "2026-12-08");
assert.equal(adv.level, "deload", adv.signals.join(" | "));
assert.equal(deloadAdvice([], "2026-12-08").level, "ok");
assert.equal(deloadAdvice([], "2026-12-08", "2026-10-27").level, "deload"); // semaine 7 : deload planifié

// Export texte
const txt = exportLog({ ...logs[0], endedAt: 45 * 60000 });
assert.match(txt, /Développé couché : 5 @ 80 kg \(dur\)/);
assert.match(txt, /Durée : 45 min/);

// Disques
assert.deepEqual(platesFor(100).side, [25, 15]);
assert.equal(platesFor(62.5).rest, 0);
assert.equal(platesFor(61).rest, 1);

// Import : jours, repos
assert.equal(parseWeekday("Mercredi"), 2);
assert.equal(parseWeekday("lun."), 0);
assert.equal(parseWeekday(7), 6);
assert.equal(parseRest("2 min"), 120);
assert.equal(parseRest("1'30"), 90);
assert.equal(parseRest("90 s"), 90);

// Texte libre avec superset et repos
const free = parseProgram(`Programme Force
Push (lundi)
Développé couché 4x6 @ 80 kg repos 3 min
A1. Élévations latérales 3x12 à 8kg
A2. Face pull 3x15
Dropset
Extension triceps poulie 3x10

Pull (jeudi)
- Tractions : 4 séries de 8
- Rowing barre 3×10 60kg RPE 8`);
assert.equal(free.name, "Programme Force");
assert.equal(free.sessions.length, 2);
assert.deepEqual(free.sessions.map((s) => s.weekday), [0, 3]);
const push = free.sessions[0].exercises;
assert.deepEqual(push[0], { name: "Développé couché", sets: 4, reps: "6", load: 80, rest: 180, group: undefined, kind: undefined, warmup: undefined, rpe: undefined });
assert.equal(push[1].group, "A");
assert.equal(push[1].kind, "superset");
assert.equal(push[1].load, 8);
assert.equal(push[3].kind, "dropset");
assert.equal(free.sessions[1].exercises[0].sets, 4);
assert.equal(free.sessions[1].exercises[1].rpe, 8);

// Tableau collé depuis Sheets (tabulations, en-tête)
const tsv = parseProgram("Séance\tJour\tExercice\tSéries\tReps\tCharge\tRepos\nLegs\tmardi\tSquat\t5\t5\t100\t3 min\nLegs\tmardi\tLeg curl\t3\t12\t\t60\nUpper\tvendredi\tDéveloppé couché\t4\t8\t70\t120");
assert.deepEqual(tsv.sessions.map((s) => [s.name, s.weekday, s.exercises.length]), [["Legs", 1, 2], ["Upper", 4, 1]]);
assert.equal(tsv.sessions[0].exercises[0].rest, 180);
assert.equal(tsv.sessions[0].exercises[1].load, undefined);

// CSV point-virgule
const csv = parseProgram('exercice;séries;reps;charge\nSquat;3;5;"100,5"\nPresse;3;10;');
assert.equal(csv.sessions[0].exercises[0].load, 100.5);
assert.equal(csv.sessions[0].weekday, 0);

// JSON (avec bloc de code autour, comme le renvoient les IA)
const json = parseProgram('```json\n{"name":"PPL","sessions":[{"name":"Push","day":"samedi","exercises":[{"name":"Dips","sets":"3","reps":10,"rest":"90 s","kind":"superset","group":"A"}]}]}\n```');
assert.equal(json.sessions[0].weekday, 5);
assert.deepEqual(json.sessions[0].exercises[0], { name: "Dips", sets: 3, reps: "10", load: undefined, rest: 90, kind: "superset", group: "A", warmup: undefined, rpe: undefined, notes: undefined });
assert.throws(() => parseProgram('{"sessions":[]}'), /JSON illisible/);
assert.throws(() => parseProgram("bonjour"), /Aucun exercice/);

// Modèles : chaque séance a des exercices et un jour valide
for (const t of TEMPLATES) for (const s of t.sessions) assert.ok(s.exercises.length && s.weekday >= 0 && s.weekday <= 6);

// Retours de revue : petites charges toujours en baisse, poids du corps, consignes, « Séance 1/2/3 »
const light = (load: number) => nextLoad({ name: "Élévations latérales", target: { sets: 1, reps: "12", rpe: 8 }, sets: [{ load, reps: 12, done: true, feeling: "echec" }] }).load!;
assert.ok(light(4) < 4 && light(1.5) < 1.5 && light(60) === 57.5);
assert.match(nextLoad({ name: "Tractions", sets: [{ reps: 8, done: true, feeling: "ok" }] }).reason, /Poids du corps/);
const notes = parseProgram(`Push (lundi)
Développé couché 4x6
Contrôler la descente
Dips 3x10`);
assert.equal(notes.sessions.length, 1);
assert.equal(notes.sessions[0].exercises[0].notes, "Contrôler la descente");
assert.equal(notes.sessions[0].exercises.length, 2);
const numbered = parseProgram(`Séance 1
Squat 3x5

Séance 2
Dips 3x10

Séance 3
Tractions 3x8`);
assert.deepEqual(numbered.sessions.map((s) => s.weekday), [0, 2, 4]);

console.log("check-sport : OK");

// ---- Statistiques ----
const { muscleSets, e1rmSeries, records, weekStreak } = await import("../src/modules/sport/stats.ts");
const L = (day: string, name: string, load: number, reps: number, n = 3): Log => ({
  day, name: "S", startedAt: 0,
  exercises: [{ name, sets: [{ load: 20, reps: 10, done: true, warmup: true }, ...Array.from({ length: n }, () => ({ load, reps, done: true, feeling: "ok" as const }))] }],
});
const hist = [L("2026-12-01", "Développé couché", 80, 5), L("2026-12-03", "Squat", 100, 5), L("2026-12-08", "Développé couché", 85, 5, 2)];
const ms = muscleSets(hist, "2026-12-07", "2026-12-13");
assert.equal(ms.get("pectoraux"), 2); // séries de chauffe exclues, semaine en cours seulement
assert.equal(ms.get("triceps"), 1); // secondaire = demi-série
assert.equal(ms.get("quadriceps"), undefined);
const ser = e1rmSeries(hist, "développé couché");
assert.deepEqual(ser.map((p) => p.day), ["2026-12-01", "2026-12-08"]);
assert.ok(ser[1].value > ser[0].value);
const rec = records(hist);
assert.equal(rec.length, 2);
assert.equal(rec[0].name, "Développé couché");
assert.equal(rec[0].day, "2026-12-08");
assert.equal(rec[0].beaten, true); // 85 kg bat 80 kg
assert.equal(rec[1].beaten, false); // squat : première fois, pas un record battu
assert.equal(weekStreak(["2026-12-08", "2026-12-02", "2026-11-24"], "2026-12-09"), 3);
assert.equal(weekStreak(["2026-12-02", "2026-11-24"], "2026-12-09"), 2); // rien cette semaine : on part de la précédente
assert.equal(weekStreak(["2026-11-17"], "2026-12-09"), 0);
console.log("check-sport (stats) : OK");

{
  const { ligneSeance } = await import("../src/modules/sport/model.ts");
  const s = (programId: string, name: string, weekday: number, order = 0) => ({ programId, name, weekday, order, exercises: [] });
  const seances = [s("p1", "Haut", 1, 1), s("p1", "Gainage", 1, 0), s("p1", "Bas", 3), s("p2", "Autre", 1)];
  assert.equal(ligneSeance(seances, "p1", "2026-12-08"), "Séance du jour : Gainage, Haut"); // mardi, ordre respecté, autre programme ignoré
  assert.equal(ligneSeance(seances, "p1", "2026-12-07"), null); // lundi : repos
  assert.equal(ligneSeance(seances, undefined, "2026-12-08"), null); // pas de programme actif
  console.log("check-sport (rappel de séance) : OK");
}
