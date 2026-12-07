// Vérifie gemini.ts sans réseau (fetch simulé) : node --experimental-strip-types scripts/check-gemini.ts
import assert from "node:assert/strict";
import { z } from "zod";
import { genererJson, QuotaGeminiError } from "../src/modules/career/cv-canva/gemini.ts";

process.env.GEMINI_API_KEY = "test";
const Schema = z.object({ titre: z.string() });
let requete: { url: string; body: any } | null = null;
const repondre = (status: number, corps: unknown) => {
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    requete = { url, body: JSON.parse(init.body as string) };
    return new Response(JSON.stringify(corps), { status });
  }) as typeof fetch;
};

// réponse normale : JSON validé, parties « thought » ignorées, schéma envoyé sans $schema
repondre(200, { candidates: [{ finishReason: "STOP", content: { parts: [{ text: "réflexion", thought: true }, { text: '{"titre":"Technicien"}' }] } }] });
const ok = await genererJson(Schema, "sys", [{ role: "user", text: "offre" }]);
assert.equal(ok.data.titre, "Technicien");
assert.match(requete!.url, /gemini-3\.5-flash-lite:generateContent$/);
assert.equal(requete!.body.generationConfig.responseJsonSchema.$schema, undefined);
assert.deepEqual(requete!.body.generationConfig.responseJsonSchema.required, ["titre"]);

// 429 par minute : délai repris de RetryInfo
repondre(429, { error: { details: [{ retryDelay: "37.2s" }] } });
await assert.rejects(genererJson(Schema, "s", [{ role: "user", text: "x" }]), (e: Error) => e instanceof QuotaGeminiError && /38 s/.test(e.message));

// 429 quota du jour
repondre(429, { error: { details: [{ violations: [{ quotaId: "GenerateRequestsPerDayPerProjectPerModel-FreeTier" }] }] } });
await assert.rejects(genererJson(Schema, "s", [{ role: "user", text: "x" }]), /du jour/);

// refus et JSON hors schéma
repondre(200, { promptFeedback: { blockReason: "SAFETY" } });
await assert.rejects(genererJson(Schema, "s", [{ role: "user", text: "x" }]), /refusée/);
repondre(200, { candidates: [{ finishReason: "MAX_TOKENS", content: { parts: [{ text: '{"titre":' }] } }] });
await assert.rejects(genererJson(Schema, "s", [{ role: "user", text: "x" }]), /illisible.*MAX_TOKENS/);

console.log("gemini.ts : OK");
