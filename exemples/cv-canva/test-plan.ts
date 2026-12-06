// Vérifie la chaîne plan -> contrôles -> modifications avec une réponse simulée (sans appel API).
import { readFileSync, writeFileSync } from "node:fs";
import { planifierCv } from "../../src/modules/career/cv-canva/server.ts";
import { apercu } from "../../src/modules/career/cv-canva/index.ts";

const reponse = JSON.parse(readFileSync("exemples/cv-canva/reponse-simulee.json", "utf8"));
const fauxClient = { beta: { messages: { parse: async () => ({ stop_reason: "end_turn", parsed_output: reponse }) } } };
const plan = await planifierCv(readFileSync("exemples/cv-canva/offre-technico-commerciale.txt", "utf8"), { client: fauxClient as any });
writeFileSync("exemples/cv-canva/plan-exemple.json", JSON.stringify(plan, null, 2));
writeFileSync("exemples/cv-canva/apercu-exemple.md", apercu(plan));
console.log(apercu(plan));
