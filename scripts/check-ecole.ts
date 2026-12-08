// Vérifie le planning de révisions (sans réseau) : node --experimental-strip-types scripts/check-ecole.ts
import assert from "node:assert/strict";
import { addDays, aRateUnCreneau, lireChapitres, planifier, type Examen } from "../src/modules/ecole/revisions.ts";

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

// ---- Révision espacée, statuts, notes ----
{
  const { statutOf, statutPatch, joursAvant } = await import("../src/modules/ecole/revisions.ts");
  const ex = exam({ date: addDays(t, 10), chapters: ["A", "B"], spaced: true });
  const sp = planifier(ex, t);
  const firstA = sp.find((s) => !s.review && s.chapters.includes("A"))!.date;
  assert.deepEqual(sp.filter((s) => s.review && s.chapters.includes("A")).map((s) => s.date), [1, 3, 7].map((g) => addDays(firstA, g)).filter((d) => d < ex.date));
  assert.ok(sp.every((s) => s.date < ex.date));
  // une relecture cochée ne compte pas comme « chapitre vu » : il reste à réviser
  const re = planifier({ ...ex, slots: [{ date: addDays(t, -1), chapters: ["A"], done: true, review: true }] }, t);
  assert.ok(re.some((s) => !s.review && !s.done && s.chapters.includes("A")));
  // chapitre déjà vu (coché il y a 2 jours) : ses relectures J+3 et J+7 à venir sont reconstruites après une replanification
  const vu = planifier({ ...ex, slots: [{ date: addDays(t, -2), chapters: ["A"], done: true }] }, t);
  assert.deepEqual(vu.filter((s) => s.review && s.chapters.includes("A")).map((s) => s.date), [addDays(t, 1), addDays(t, 5)]);
  // relecture déjà cochée : pas recréée
  const vu2 = planifier({ ...ex, slots: [{ date: addDays(t, -2), chapters: ["A"], done: true }, { date: addDays(t, 1), chapters: ["A"], done: true, review: true }] }, addDays(t, 1));
  assert.equal(vu2.filter((s) => s.review && !s.done && s.date === addDays(t, 1)).length, 0);
  assert.equal(statutOf({ done: 0, enCours: true }), "en_cours");
  assert.equal(statutOf({ done: 1, enCours: true }), "fait");
  assert.deepEqual(statutPatch("a_faire"), { done: 0, enCours: false });
  assert.equal(joursAvant(addDays(t, 3), t), 3);

  const { moyenne, moyenneGenerale, noteNecessaire } = await import("../src/modules/ecole/notes.ts");
  const n = (subject: string, value: number, coef = 1, outOf = 20) => ({ subject, value, outOf, coef, date: t });
  assert.equal(moyenne([n("R", 10), n("R", 16, 2)]), 14);
  assert.equal(moyenne([n("R", 5, 1, 10)]), 10); // barème sur 10
  assert.equal(moyenne([]), null);
  assert.equal(moyenneGenerale([n("R", 10), n("M", 16)], [{ name: "R", coef: 1 }, { name: "M", coef: 3 }]), 14.5);
  assert.equal(noteNecessaire([n("R", 10)], 12, 1), 14); // (12*2 - 10) / 1
  assert.equal(noteNecessaire([], 12, 2), 12);
  console.log("check-ecole (espacé, notes) : OK");
}

// ---- Emploi du temps .ics et alternance ----
{
  const { parseIcs, icsDate, lieuDu, RYTHME_DEFAUT } = await import("../src/modules/ecole/edt.ts");
  assert.equal(icsDate("20261208T083000"), "2026-12-08T08:30");
  assert.equal(icsDate("20261208"), "2026-12-08T00:00");
  assert.equal(icsDate("nimporte"), null);
  const ics = [
    "BEGIN:VCALENDAR", "BEGIN:VEVENT", "UID:a1", "SUMMARY:Réseaux\\, TP", "LOCATION:Salle B2",
    "DTSTART;TZID=Europe/Paris:20261207T083000", "DTEND;TZID=Europe/Paris:20261207T103000",
    "RRULE:FREQ=WEEKLY;COUNT=3", "EXDATE;TZID=Europe/Paris:20261214T083000", "END:VEVENT",
    "BEGIN:VEVENT", "UID:b2", "SUMMARY:Anglais avec une description tr", " ès longue", "DTSTART:20261209T130000", "DTEND:20261209T150000",
    "RRULE:FREQ=WEEKLY;BYDAY=WE,FR;UNTIL=20261212T000000", "END:VEVENT",
    "BEGIN:VEVENT", "SUMMARY:Annulé", "STATUS:CANCELLED", "DTSTART:20261210T080000", "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
  const c = parseIcs(ics, "2027-06-30");
  const res = c.filter((x) => x.uid === "a1");
  assert.deepEqual(res.map((x) => x.start), ["2026-12-07T08:30", "2026-12-21T08:30"]); // 3 occurrences moins l'exception
  assert.equal(res[0].title, "Réseaux, TP");
  assert.equal(res[0].location, "Salle B2");
  assert.equal(res[0].end, "2026-12-07T10:30");
  const ang = c.filter((x) => x.uid === "b2");
  assert.deepEqual(ang.map((x) => x.start), ["2026-12-09T13:00", "2026-12-11T13:00"]); // mercredi + vendredi, jusqu'au 12
  assert.equal(ang[0].title, "Anglais avec une description très longue");
  assert.ok(!c.some((x) => x.title === "Annulé"));
  assert.equal(parseIcs(ics, "2026-12-08").filter((x) => x.uid === "a1").length, 1); // horizon

  const r = { ...RYTHME_DEFAUT, periodes: [{ from: "2026-12-21", to: "2026-12-31", lieu: "entreprise" as const }] };
  assert.equal(lieuDu(r, "2026-12-07"), "ecole"); // lundi
  assert.equal(lieuDu(r, "2026-12-09"), "entreprise"); // mercredi
  assert.equal(lieuDu(r, "2026-12-12"), "libre"); // samedi
  assert.equal(lieuDu(r, "2026-12-21"), "entreprise"); // période qui remplace le lundi école
  // occurrence déplacée (RECURRENCE-ID), journée entière ignorée, VALARM ignoré, paramètre entre guillemets avec « : », DAILY + BYDAY
  const ics2 = [
    "BEGIN:VCALENDAR",
    "BEGIN:VEVENT", "UID:r", "SUMMARY:Réseaux", "DTSTART:20261207T083000", "DTEND:20261207T103000", "RRULE:FREQ=WEEKLY;COUNT=3",
    "BEGIN:VALARM", "SUMMARY:Rappel", "TRIGGER:-PT10M", "END:VALARM", "END:VEVENT",
    "BEGIN:VEVENT", "UID:r", "RECURRENCE-ID:20261214T083000", "SUMMARY:Réseaux", "DTSTART:20261214T140000", "DTEND:20261214T160000", 'LOCATION;ALTREP="http://plan.example/b12":B12', "END:VEVENT",
    "BEGIN:VEVENT", "UID:v", "SUMMARY:Vacances", "DTSTART;VALUE=DATE:20261221", "DTEND;VALUE=DATE:20270104", "END:VEVENT",
    "BEGIN:VEVENT", "UID:d", "SUMMARY:Stand-up", "DTSTART:20261211T090000", "DTEND:20261211T091500", "RRULE:FREQ=DAILY;BYDAY=MO,TU,WE,TH,FR;COUNT=3", "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
  const c2 = parseIcs(ics2, "2027-01-31");
  assert.deepEqual(c2.filter((c) => c.title === "Réseaux").map((c) => c.start), ["2026-12-07T08:30", "2026-12-14T14:00", "2026-12-21T08:30"]);
  assert.equal(c2.find((c) => c.start === "2026-12-14T14:00")?.location, "B12");
  assert.ok(!c2.some((c) => c.title === "Vacances" || c.title === "Rappel"));
  assert.deepEqual(c2.filter((c) => c.title === "Stand-up").map((c) => c.start.slice(0, 10)), ["2026-12-11", "2026-12-14", "2026-12-15"]); // vendredi puis lundi, mardi
  console.log("check-ecole (edt, alternance) : OK");
}

{
  const { reviser, tempsParMatiere, fmtDuree } = await import("../src/modules/ecole/etude.ts");
  const t = "2026-12-08";
  assert.deepEqual(reviser({ box: 1 }, true, t), { box: 2, due: "2026-12-10" });
  assert.deepEqual(reviser({ box: 5 }, true, t), { box: 5, due: "2026-12-24" });
  assert.deepEqual(reviser({ box: 4 }, false, t), { box: 1, due: "2026-12-09" });
  assert.deepEqual(reviser({ box: 0 }, true, t).box, 2);
  const tm = tempsParMatiere([{ subject: "Réseaux", day: "2026-12-01", minutes: 25 }, { subject: "Maths", day: "2026-12-07", minutes: 25 }, { subject: "Réseaux", day: "2026-12-08", minutes: 50 }], "2026-12-02");
  assert.deepEqual(tm, [{ subject: "Réseaux", minutes: 50 }, { subject: "Maths", minutes: 25 }]);
  assert.equal(fmtDuree(25), "25 min");
  assert.equal(fmtDuree(125), "2 h 05");
  assert.equal(fmtDuree(120), "2 h");
  console.log("check-ecole (fiches, temps) : OK");
}
