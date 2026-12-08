// Lance tous les tests unitaires scripts/check-*.ts (sauf ceux qui appellent le réseau) : npm test
import { readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";

const NETWORK = new Set(["check-gemini.ts"]);
const files = readdirSync("scripts").filter((f) => /^check-.*\.ts$/.test(f) && !NETWORK.has(f));
for (const f of files) execFileSync(process.execPath, ["--experimental-strip-types", "--no-warnings", `scripts/${f}`], { stdio: "inherit" });
console.log(`${files.length} fichiers de tests : OK`);
