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
