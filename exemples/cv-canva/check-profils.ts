import { PROFILS } from "../../src/modules/career/cv-canva/index.ts";
import { LIMITES } from "../../src/modules/career/cv-canva/server.ts";
for (const p of Object.values(PROFILS)) {
  const longues = p.competences.filter((l) => l.length > LIMITES.ligneCourte);
  console.log(p.id, "titre", p.titre.length, "accroche", p.accroche.length, "max ligne", Math.max(...p.competences.map((l) => l.length)), "longues", longues.length);
}
