// Vérifie les règles du suivi de candidatures (sans réseau) : node --experimental-strip-types scripts/check-carriere.ts
import assert from "node:assert/strict";
import { addDays, interviewSoon, isDue, markFollowedUp, statusChange, today } from "../src/modules/career/automation.ts";
import { cvMatch, pertinence } from "../src/modules/career/match.ts";
import { COLUMNS, STATUSES, type Application } from "../src/modules/career/types.ts";

const app = (p: Partial<Application>) => ({ company: "X", position: "Support", profile: "dev", status: "a_postuler", events: [], createdAt: "", ...p }) as Application;
const t = today();

// envoi : relance à J+7 après l'envoi
const sent = { ...app({}), ...statusChange(app({}), "postule") };
assert.equal(sent.appliedAt, t);
assert.equal(sent.nextFollowupAt, addDays(t, 7));
// première relance faite à J+7 : la suivante tombe à J+14 après l'envoi
const j7 = app({ status: "postule", appliedAt: addDays(t, -7), nextFollowupAt: t });
assert.ok(isDue(j7));
const r1 = { ...j7, ...markFollowedUp(j7) };
assert.equal(r1.status, "relance");
assert.equal(r1.nextFollowupAt, addDays(t, 7)); // = envoi + 14
// relance faite en retard (après J+14) : dans 7 jours, pas dans le passé
const late = app({ status: "postule", appliedAt: addDays(t, -20) });
assert.equal(markFollowedUp(late).nextFollowupAt, addDays(t, 7));
// relances suivantes : 7 jours après chaque relance
assert.equal(markFollowedUp(r1).nextFollowupAt, addDays(t, 7));
// fin de candidature : plus de relance
assert.equal(statusChange(r1, "refuse").nextFollowupAt, undefined);

// entretiens : visibles de aujourd'hui à J+3, pas ceux passés ni ceux d'une candidature refusée
assert.ok(interviewSoon(app({ status: "entretien", rdv: { at: `${addDays(t, 2)}T14:30` } })));
assert.ok(!interviewSoon(app({ status: "entretien", rdv: { at: `${addDays(t, 4)}T14:30` } })));
assert.ok(!interviewSoon(app({ status: "entretien", rdv: { at: `${addDays(t, -1)}T14:30` } })));
assert.ok(!interviewSoon(app({ status: "refuse", rdv: { at: `${t}T18:00` } })));

// colonnes : chaque statut est dans exactement une colonne
for (const s of STATUSES) assert.equal(COLUMNS.filter((c) => c.statuses.includes(s.id)).length, 1, s.id);

// pertinence : moyenne veille / CV, bornée à 0-100 ; sans compétence repérée, la note de la veille seule
const offre = { score: 80, title: "Technicien support", description: "Windows, Active Directory, GLPI" };
const cv = cvMatch(offre).score!;
assert.equal(pertinence(offre), Math.round((80 + cv) / 2));
assert.equal(pertinence({ score: 45, title: "Poste", description: "" }), 45);
for (const s of [0, 100]) { const p = pertinence({ ...offre, score: s }); assert.ok(p >= 0 && p <= 100); }

console.log("check-carriere : OK");

{
  const { etapeAtteinte, entonnoir, envoisParSemaine, filActivite, remplir } = await import("../src/modules/career/suivi.ts");
  const base = { events: [], createdAt: "2026-11-01T10:00:00Z" } as never as import("../src/modules/career/types.ts").Application;
  const apps = [
    { ...base, id: "a", company: "A", position: "Dev", status: "a_postuler" },
    { ...base, id: "b", company: "B", position: "Dev", status: "postule", appliedAt: "2026-12-07" },
    { ...base, id: "c", company: "C", position: "Dev", status: "refuse", appliedAt: "2026-12-01",
      events: [{ at: "2026-12-02T09:00:00Z", type: "status", detail: "Postulé → Entretien" }, { at: "2026-12-05T09:00:00Z", type: "status", detail: "Entretien → Refusé" }] },
    { ...base, id: "d", company: "D", position: "Dev", status: "offre", appliedAt: "2026-11-20" },
  ] as never as import("../src/modules/career/types.ts").Application[];
  assert.deepEqual(apps.map(etapeAtteinte), [0, 1, 2, 3]); // C refusée après un entretien compte comme entretien
  assert.deepEqual(entonnoir(apps).map((s) => [s.n, s.taux]), [[4, null], [3, 75], [2, 67], [1, 50]]);
  const w = envoisParSemaine(apps, "2026-12-08", 3);
  assert.deepEqual(w, [{ semaine: "2026-11-23", n: 0 }, { semaine: "2026-11-30", n: 1 }, { semaine: "2026-12-07", n: 1 }]);
  assert.equal(filActivite(apps)[0].detail, "Entretien → Refusé");
  assert.equal(remplir("Bonjour {contact},\nPoste {poste} chez {entreprise} {inconnu}", { company: "Acme", position: "Dev" }), "Bonjour,\nPoste Dev chez Acme {inconnu}");
  assert.equal(remplir("Bonjour {contact},", { contactName: "Mme Martin (RH)" }), "Bonjour Mme Martin,");
  // candidature spontanée, date d'envoi absente, « $ » dans un nom
  const { MODELES_DEFAUT } = await import("../src/modules/career/suivi.ts");
  const r0 = MODELES_DEFAUT[0].body;
  assert.ok(remplir(r0, { kind: "spontanee", company: "Acme", position: "À préciser" }).includes("concernant ma candidature spontanée en alternance."));
  assert.ok(remplir(r0, { company: "Acme", position: "Dev", appliedAt: "2026-12-01" }).includes("au poste de Dev en alternance, envoyée le 1 décembre."));
  assert.equal(remplir("Bonjour {contact},", { contactName: "Jean $& Co" }), "Bonjour Jean $& Co,");
  console.log("check-carriere (suivi) : OK");
}
