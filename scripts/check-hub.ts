// Vérifie la disposition des tuiles : node --experimental-strip-types scripts/check-hub.ts
import assert from "node:assert/strict";
import { classement, semaineIso, statsSemaine } from "../src/core/stats.ts";
import { addDays } from "../src/modules/productivity/taches.ts";
import { arrange, deplacer } from "../src/core/layout.ts";

const tiles = ["a.1", "a.2", "b.1", "c.1"].map((key) => ({ key }));
// ordre enregistré partiel : les tuiles connues d'abord, les nouvelles ensuite dans l'ordre des modules
assert.deepEqual(arrange(tiles, { order: ["b.1", "a.1"], hidden: [] }).shown.map((t) => t.key), ["b.1", "a.1", "a.2", "c.1"]);
const r = arrange(tiles, { order: [], hidden: ["a.2"] });
assert.deepEqual(r.shown.map((t) => t.key), ["a.1", "b.1", "c.1"]);
assert.deepEqual(r.hidden.map((t) => t.key), ["a.2"]);
assert.deepEqual(deplacer(["a", "b", "c"], "b", -1), ["b", "a", "c"]);
assert.deepEqual(deplacer(["a", "b", "c"], "c", 1), ["a", "b", "c"]);
assert.deepEqual(deplacer(["a", "b", "c"], "x", 1), ["a", "b", "c"]);
console.log("check-hub : OK");

{
  const { filtrer, norm } = await import("../src/core/commands.ts");
  const cmds = [
    { id: "1", label: "École : Devoirs", group: "Aller à" },
    { id: "2", label: "Réglages", group: "Aller à", keywords: "theme prenom" },
    { id: "3", label: "Devoirs à rendre", group: "Aller à" },
  ];
  assert.equal(norm("  Écolé "), "ecole");
  assert.deepEqual(filtrer(cmds, "ecole dev").map((c) => c.id), ["1"]);
  assert.deepEqual(filtrer(cmds, "theme").map((c) => c.id), ["2"]);
  assert.deepEqual(filtrer(cmds, "devoirs").map((c) => c.id), ["3", "1"]); // commence par la recherche d'abord
  assert.equal(filtrer(cmds, "").length, 3);
  console.log("check-hub (commandes) : OK");
}

{
  const { dansCorbeille, aPurger, pierreTombale, joursRestants, libelle, enTrop } = await import("../src/core/corbeille.ts");
  const J = 86_400_000, now = 100 * J;
  const r = { id: "a", updatedAt: now - 5 * J, deleted: 1, title: "Note" };
  assert.ok(dansCorbeille(r, now)); assert.ok(!aPurger(r, now)); assert.equal(joursRestants(r, now), 25);
  const vieux = { ...r, updatedAt: now - 31 * J };
  assert.ok(!dansCorbeille(vieux, now)); assert.ok(aPurger(vieux, now));
  // vidée : nouvelle date (la synchro la propage), date de suppression gardée
  assert.deepEqual(pierreTombale(vieux, now), { id: "a", updatedAt: now, deletedAt: now - 31 * J, deleted: 1, purged: 1 });
  assert.ok(!aPurger(pierreTombale(vieux, now), now)); // déjà vidé
  assert.ok(!dansCorbeille(pierreTombale(r, now), now));
  // le délai part de la suppression, pas de la dernière modification
  assert.equal(joursRestants({ id: "b", updatedAt: now, deletedAt: now - 10 * J, deleted: 1 }, now), 20);
  assert.ok(!dansCorbeille({ ...r, deleted: 0 }, now));
  assert.equal(libelle({ id: "x", updatedAt: 0, text: "Acheter\ndu pain" }), "Acheter");
  assert.equal(libelle({ id: "x", updatedAt: 0, day: "2026-12-08" }), "2026-12-08");
  assert.deepEqual(enTrop([1, 5, 3, 9, 2].map((at) => ({ at })), 3).map((x) => x.at), [2, 1]);
  console.log("check-hub (corbeille, sauvegardes) : OK");
}

{
  const { heureAtteinte, composerResume, resumeDu, pluriel } = await import("../src/core/resume.ts");
  const { ligneProductivite } = await import("../src/modules/productivity/resume.ts");
  const { ligneEcole } = await import("../src/modules/ecole/resume.ts");
  const at = (h: number, m: number) => new Date(2026, 11, 8, h, m);
  assert.ok(heureAtteinte("08:00", at(8, 0))); assert.ok(!heureAtteinte("08:00", at(7, 59))); assert.ok(!heureAtteinte("8h", at(9, 0)));
  assert.ok(resumeDu("08:00", null, "2026-12-08", at(9, 0)));
  assert.ok(!resumeDu("08:00", "2026-12-08", "2026-12-08", at(9, 0))); // déjà envoyé aujourd'hui
  assert.ok(!resumeDu("", null, "2026-12-08", at(9, 0))); // désactivé
  assert.ok(!resumeDu("08:00", null, "2026-12-08", at(14, 0), at(14, 0).getTime())); // activé après l'heure : pas aujourd'hui
  assert.ok(!resumeDu("18:00", null, "2026-12-08", at(17, 59), at(14, 1).getTime()));
  assert.ok(resumeDu("18:00", null, "2026-12-08", at(18, 0), at(14, 1).getTime())); // réglé sur 18 h : envoyé à 18 h
  assert.ok(resumeDu("08:00", null, "2026-12-09", new Date(2026, 11, 9, 8, 0), at(14, 0).getTime())); // lendemain : normal
  assert.equal(composerResume([null, "a", " ", "b"]), "a\nb"); assert.equal(composerResume([null]), null);
  assert.equal(pluriel(1, "tâche"), "1 tâche"); assert.equal(pluriel(2, "tâche"), "2 tâches");
  const J = "2026-12-08"; // un mardi
  const todos = [{ day: J, done: 0 as const }, { day: J, done: 1 as const }, { day: "2026-12-01", done: 0 as const }, { day: "2026-12-09", done: 0 as const }];
  const hab = [{ id: "h1", days: [] }, { id: "h2", days: [2] }, { id: "h3", days: [3] }, { id: "h4", days: [], archived: 1 as const }];
  assert.equal(ligneProductivite(todos, hab, new Set(["h1:" + J]), J), "1 tâche aujourd'hui, 1 en retard, 1 habitude à cocher");
  assert.equal(ligneProductivite([], [], new Set(), J), null);
  const ech = [{ title: "Exposé", date: J, done: 0 as const }, { title: "TP", date: "2026-12-09", done: 0 as const }, { title: "QCM", date: "2026-12-09", done: 0 as const }, { title: "Fini", date: J, done: 1 as const }];
  assert.equal(ligneEcole(ech, J, "2026-12-09"), "1 échéance aujourd'hui (Exposé), 2 échéances demain");
  assert.equal(ligneEcole([], J, "2026-12-09"), null);
  console.log("check-hub (résumé du jour) : OK");
}

{
  const { normaliserCode, nouveauCode, afficherCode, verifierInscription, ALPHABET } = await import("../src/core/inscription.ts");
  assert.equal(ALPHABET.length, 32);
  assert.equal(normaliserCode(" abcd-efgh "), "ABCDEFGH");
  assert.equal(normaliserCode("ABCDEFG0"), null); // 0 exclu
  assert.equal(normaliserCode("ABC"), null);
  const c = nouveauCode(); assert.equal(normaliserCode(c), c);
  assert.equal(nouveauCode(() => new Uint8Array([0, 31, 32, 255, 1, 2, 3, 4])), "A9A9BCDE");
  assert.equal(afficherCode("ABCDEFGH"), "ABCD-EFGH");
  const ok = { email: "sam@exemple.test", password: "unlongmotdepasse", code: "abcd-efgh" };
  assert.equal(verifierInscription(ok), null);
  assert.match(verifierInscription({ ...ok, email: "sam@" })!, /e-mail/);
  assert.match(verifierInscription({ ...ok, password: "court" })!, /trop court/);
  assert.match(verifierInscription({ ...ok, password: "x".repeat(73) })!, /trop long/);
  assert.match(verifierInscription({ ...ok, code: "ZZZ" })!, /Code/);
  assert.match(verifierInscription({})!, /e-mail/);
  console.log("check-hub (invitations) : OK");
}

{
  const { modulesActifs, OBLIGATOIRES_PROPRIO } = await import("../src/core/modulesActifs.ts");
  const tous = ["productivity", "ecole", "sport", "career", "infos", "gaming"].map((id) => ({ id }));
  const ids = (l: { id: string }[]) => l.map((m) => m.id);
  assert.deepEqual(ids(modulesActifs(tous, undefined, null)), ids(tous));
  assert.deepEqual(ids(modulesActifs(tous, ["sport", "gaming"], "user")), ["productivity", "ecole", "career", "infos"]);
  assert.deepEqual(ids(modulesActifs(tous, ["sport", "gaming"], "owner")), ["productivity", "ecole", "sport", "career", "infos"]); // sport imposé
  assert.deepEqual(ids(modulesActifs(tous, ids(tous), "user")), ["productivity"]); // jamais vide
  assert.equal(OBLIGATOIRES_PROPRIO.length, 4);
  console.log("check-hub (modules au choix) : OK");
}

// partage : semaine ISO, totaux de la semaine, classement
{
  assert.equal(semaineIso("2026-12-08"), "2026-W50");
  assert.equal(semaineIso("2026-01-01"), "2026-W01"); // jeudi
  assert.equal(semaineIso("2027-01-01"), "2026-W53"); // vendredi : semaine de l'année d'avant
  assert.equal(semaineIso("2024-12-30"), "2025-W01"); // lundi : semaine de l'année d'après
  assert.equal(semaineIso("2026-03-30"), "2026-W14"); // heure d'été
  assert.equal(semaineIso("2026-07-01"), "2026-W27");
  for (let k = 0, j = "2026-01-05"; k < 60; k++, j = addDays(j, 7)) // 60 lundis de suite : numéros consécutifs
    assert.equal(semaineIso(j), k < 52 ? `2026-W${String(k + 2).padStart(2, "0")}` : semaineIso(j));
  const st = statsSemaine({
    seances: [{ day: "2026-12-07", endedAt: 1 }, { day: "2026-12-13", endedAt: 1 }, { day: "2026-12-08" }, { day: "2026-12-14", endedAt: 1 }],
    pomodoros: [{ day: "2026-12-09", minutes: 25 }, { day: "2026-12-10", minutes: 24.6 }, { day: "2026-12-06", minutes: 50 }],
    todos: [{ done: 1, doneAt: new Date("2026-12-08T10:00:00").getTime() }, { done: 0, doneAt: new Date("2026-12-08T10:00:00").getTime() }, { done: 1 }, { done: 1, doneAt: new Date("2026-12-01T10:00:00").getTime() }],
    habitudes: [{ day: "2026-12-07" }, { day: "2026-12-13" }, { day: "2026-12-15" }],
  }, "2026-12-10");
  assert.deepEqual(st, { seances: 2, etude_min: 50, taches: 1, habitudes: 2 });
  const c = classement([{ n: "a", stats: { seances: 2 } }, { n: "b", stats: { seances: 5 } }, { n: "c", stats: { seances: 2 } }, { n: "d", stats: {} }], "seances");
  assert.deepEqual(c.map((x) => [x.n, x.rang, x.valeur]), [["b", 1, 5], ["a", 2, 2], ["c", 2, 2], ["d", 4, 0]]);
  console.log("check-hub (partage) : OK");
}


{
  const { enErreur } = await import("../src/core/erreurs.ts");
  // n'importe quelle valeur levée donne un message lisible, sans lever à son tour
  assert.equal(enErreur(new Error("a")).message, "a");
  assert.equal(enErreur("texte").message, "texte");
  assert.equal(enErreur(undefined).message, "undefined");
  assert.equal(enErreur(null).message, "null");
  assert.equal(enErreur({ message: "objet avec message" }).message, "objet avec message");
  const circulaire: Record<string, unknown> = {}; circulaire.moi = circulaire;
  assert.equal(enErreur(circulaire).message, "[object Object]");
  assert.equal(enErreur(10n).message, "10");
  assert.equal(enErreur({ code: 3 }).message, '{"code":3}');
  console.log("check-hub (erreurs) : OK");
}

{
  const { ordonner, heureRappel } = await import("../src/core/layout.ts");
  const ids = (l: { id: string }[]) => l.map((m) => m.id);
  const ms = ["a", "b", "c", "d"].map((id) => ({ id }));
  assert.deepEqual(ids(ordonner(ms, [])), ["a", "b", "c", "d"]);
  assert.deepEqual(ids(ordonner(ms, ["c", "a"])), ["c", "a", "b", "d"]); // les autres (nouveaux) après, dans leur ordre
  assert.deepEqual(ids(ordonner(ms, ["x", "d"])), ["d", "a", "b", "c"]); // module disparu ignoré
  assert.equal(heureRappel({ heure: "", resume: "" }), "08:00");
  assert.equal(heureRappel({ heure: "", resume: "07:15" }), "07:15"); // réglage d'avant repris
  assert.equal(heureRappel({ heure: "18:30", resume: "07:15" }), "18:30");

  const { scriptPrincipal, messageMaj, dateDuBuild } = await import("../src/core/versions.ts");
  const page = (h: string) => `<!doctype html><head><link rel="manifest" href="./manifest.webmanifest"><script type="module" crossorigin src="./assets/${h}.js"></script><link rel="modulepreload" href="./assets/react-1.js"></head>`;
  assert.equal(scriptPrincipal(page("index-AbC12")), "./assets/index-AbC12.js");
  assert.notEqual(scriptPrincipal(page("index-AbC12")), scriptPrincipal(page("index-XyZ34"))); // nouveau déploiement détecté
  assert.equal(scriptPrincipal("<html>maintenance</html>"), null); // page inattendue : pas de fausse nouvelle version
  assert.match(messageMaj(new Error("plugin updater not found")), /sans mise à jour automatique/);
  assert.match(messageMaj(new Error("error sending request for url")), /injoignable/);
  assert.match(messageMaj("signature verification failed"), /signature valide/);
  assert.match(messageMaj(new Error("Download request failed with status: 404 Not Found")), /introuvable sur le serveur/);
  assert.equal(messageMaj(undefined), "Erreur inconnue.");
  assert.match(dateDuBuild(new Date(2026, 11, 8, 15, 41).getTime().toString(36)) ?? "", /8 déc\. 2026.*15:41/);
  assert.equal(dateDuBuild("dev"), null);
  console.log("check-hub (paramètres, mises à jour) : OK");
}
