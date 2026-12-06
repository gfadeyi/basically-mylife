// Test en ligne de commande, hors app :
//   npx tsx scripts/cv-adapt.ts offre.txt [dev|reseau_support|technico_commercial]
// Écrit plan-<date>.json et affiche l'aperçu. Ne touche pas à Canva.
import { readFileSync, writeFileSync } from "node:fs";
import { planifierCv } from "../src/modules/career/cv-canva/server.ts";
import { apercu, type Categorie } from "../src/modules/career/cv-canva/index.ts";

const [fichier, categorie] = process.argv.slice(2);
if (!fichier) {
  console.error("Usage : npx tsx scripts/cv-adapt.ts offre.txt [categorie]");
  process.exit(1);
}
const plan = await planifierCv(readFileSync(fichier, "utf8"), { categorie: categorie as Categorie | undefined });
const sortie = `plan-${Date.now()}.json`;
writeFileSync(sortie, JSON.stringify(plan, null, 2));
console.log(apercu(plan));
console.log(`\nPlan enregistré dans ${sortie}`);
