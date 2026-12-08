// Vérifie la disposition des tuiles : node --experimental-strip-types scripts/check-hub.ts
import assert from "node:assert/strict";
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
