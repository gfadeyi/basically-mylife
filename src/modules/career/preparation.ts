// Préparation d'entretien (méthode STAR, prompt à copier, débrief) et parcours. Fonctions pures, testées par scripts/check-carriere.ts.

export interface Reponse { question: string; situation: string; tache: string; action: string; resultat: string; tags?: string[] }
export interface Debrief { ressenti: number; questions?: string; bien?: string; ameliorer?: string; suite?: string }
export type EtapeKind = "formation" | "experience" | "projet" | "certification" | "autre";
export interface Etape { date: string; end?: string; title: string; org?: string; kind: EtapeKind; description?: string }
export interface Projet { title: string; description?: string; url?: string; repo?: string; tech: string[]; date?: string }
export interface Competence { name: string; kind: "competence" | "certification"; level?: number; obtainedAt?: string; expiresAt?: string; url?: string }

export const STAR = [
  { k: "situation", label: "Situation", aide: "Le contexte : où, quand, avec qui." },
  { k: "tache", label: "Tâche", aide: "Ce que tu devais faire ou résoudre." },
  { k: "action", label: "Action", aide: "Ce que TU as fait, concrètement (« j'ai… »)." },
  { k: "resultat", label: "Résultat", aide: "Ce que ça a donné, chiffré si possible, et ce que tu en retiens." },
] as const;

/** Parties STAR encore vides (pour signaler une réponse incomplète). */
export const starManquant = (r: Reponse) => STAR.filter((s) => !r[s.k].trim()).map((s) => s.label);

/** Réponse STAR mise bout à bout, à dire à l'oral. */
export const starTexte = (r: Reponse) => STAR.map((s) => r[s.k].trim()).filter(Boolean).join(" ");

/**
 * Prompt à coller dans n'importe quel assistant (Gemini, ChatGPT…) : il ne contient que ce que l'utilisateur a saisi
 * (offre, compétences, projets, réponses STAR), rien d'écrit en dur sur la personne.
 */
export function promptEntretien(p: { poste: string; entreprise: string; offre?: string; competences: string[]; projets: Pick<Projet, "title" | "description">[]; reponses: Reponse[] }): string {
  const bloc = (titre: string, lignes: string[]) => (lignes.length ? `\n\n${titre} :\n${lignes.map((l) => `- ${l}`).join("\n")}` : "");
  return `Prépare-moi à un entretien d'alternance pour le poste de ${p.poste} chez ${p.entreprise}.

Règles : appuie-toi uniquement sur ce que je donne ci-dessous, n'invente aucune expérience ni aucun chiffre. Si l'offre demande quelque chose que je n'ai pas, dis-le et propose comment le présenter honnêtement.

Donne-moi :
1. un « Présentez-vous » de 60 à 90 secondes à l'oral, relié au poste ;
2. 8 questions probables, pourquoi le recruteur les pose, et une réponse à l'oral (méthode STAR pour les mises en situation) ;
3. 4 questions à poser au recruteur ;
4. les notions de l'offre à réviser avant, avec un conseil concret.${p.offre?.trim() ? `\n\nL'offre :\n"""\n${p.offre.trim().slice(0, 12000)}\n"""` : ""}${bloc("Mes compétences", p.competences)}${bloc("Mes projets", p.projets.map((x) => (x.description ? `${x.title} : ${x.description.replace(/\s+/g, " ").slice(0, 300)}` : x.title)))}${bloc("Mes exemples déjà préparés (STAR)", p.reponses.map((r) => `${r.question} → ${starTexte(r)}`))}`;
}

/** Certifications qui expirent dans les `jours` prochains jours (ou déjà expirées), de la plus proche à la plus lointaine. */
export const expirentBientot = (list: Competence[], today: string, jours = 60) => {
  const lim = new Date(`${today}T12:00:00`);
  lim.setDate(lim.getDate() + jours);
  const max = lim.toLocaleDateString("sv-SE");
  return list.filter((c) => c.kind === "certification" && c.expiresAt && c.expiresAt <= max).sort((a, b) => a.expiresAt!.localeCompare(b.expiresAt!));
};

/** Frise : les plus récentes d'abord ; une étape « en cours » (sans fin, avec date de début) passe devant à date égale. */
export const frise = <T extends Etape>(list: T[]) =>
  [...list].sort((a, b) => b.date.localeCompare(a.date) || Number(!b.end && b.kind !== "certification") - Number(!a.end && a.kind !== "certification"));
