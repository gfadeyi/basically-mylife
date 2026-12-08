// Test en ligne de commande, hors app :
//   npx tsx scripts/cv-adapt.ts offre.txt [dev|reseau_support|technico_commercial] [cv-modele.json]
// Sans fichier de CV : le CV fictif d'exemple (cv-canva/exemple.ts). Le .json est celui exporté depuis Carrière → Mon CV.
// Écrit plan-<date>.json et affiche l'aperçu. Ne touche pas à Canva.
import { readFileSync, writeFileSync } from "node:fs";
import { planifierCv } from "../src/modules/career/cv-canva/server.ts";
import { apercu, ModeleCvSchema, type Categorie } from "../src/modules/career/cv-canva/index.ts";
import { EXEMPLE } from "../src/modules/career/cv-canva/exemple.ts";

const [fichier, categorie, cv] = process.argv.slice(2);
if (!fichier) {
  console.error("Usage : npx tsx scripts/cv-adapt.ts offre.txt [categorie] [cv-modele.json]");
  process.exit(1);
}
const modele = cv ? ModeleCvSchema.parse(JSON.parse(readFileSync(cv, "utf8"))) : EXEMPLE;
const plan = await planifierCv(readFileSync(fichier, "utf8"), modele, { categorie: (categorie || undefined) as Categorie | undefined });
const sortie = `plan-${Date.now()}.json`;
writeFileSync(sortie, JSON.stringify(plan, null, 2));
console.log(apercu(plan));
console.log(`\nPlan enregistré dans ${sortie}`);
