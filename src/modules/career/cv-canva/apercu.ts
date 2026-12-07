import type { PlanCv } from "./plan.ts";
import { LIGNE_COORDONNEES, NOM, SECTIONS } from "./master.ts";
import { PROFILS } from "./profiles.ts";

/** Aperçu lisible (Markdown) à montrer avant toute copie dans Canva. */
export function apercu(plan: PlanCv): string {
  const a = plan.adaptation;
  const lignes = [
    `# ${plan.nom_copie}`,
    `**Profil :** ${PROFILS[a.categorie].libelle}`,
    `**Mots-clés couverts :** ${a.mots_cles_couverts.join(", ") || "aucun"}`,
    `**Mots-clés absents du CV :** ${a.mots_cles_absents.join(", ") || "aucun"}`,
    "",
    `> ${a.remarques}`,
    "",
    `## ${plan.edits.filter((e) => !e.find.startsWith("⟦CV")).length} modification(s)`,
  ];
  // Les marqueurs ⟦CVn⟧ sont une étape technique : l'aperçu montre directement avant -> après.
  const marqueurs = new Map(plan.edits.filter((e) => e.find.startsWith("⟦CV")).map((e) => [e.find, e.replace]));
  for (const e of plan.edits) {
    if (e.find.startsWith("⟦CV")) continue;
    const apres = marqueurs.get(e.replace) ?? e.replace;
    lignes.push("", `**${e.section}**`, `- avant : ${e.find}`, `- après : ${apres}`);
  }
  if (plan.alertes.length) lignes.push("", "## À vérifier (mots nouveaux)", ...plan.alertes.map((x) => `- ${x}`));
  return lignes.join("\n");
}

export const MARQUE_AJOUT = "[+ À ajouter si vrai]";
export const MARQUE_VERIFIER = "(à vérifier : absent de ton CV)";

/**
 * Tout le CV adapté, section par section dans l'ordre du modèle Canva : titre, accroche et compétences adaptés,
 * le reste recopié tel quel, et les suggestions de l'IA marquées pour que tu supprimes ce qui est en trop.
 */
export function cvComplet(plan: PlanCv): string {
  const a = plan.adaptation;
  const ajouts = (id: string) =>
    (a.suggestions ?? []) // anciens plans : pas de suggestions
      .filter((s) => s.section === id)
      .map((s) => `${MARQUE_AJOUT} ${s.texte}${s.a_verifier ? ` ${MARQUE_VERIFIER}` : ""}`);
  return [
    NOM,
    LIGNE_COORDONNEES,
    a.titre,
    "",
    "PROFIL PROFESSIONNEL",
    a.accroche,
    "",
    "COMPÉTENCES CLÉS",
    ...a.competences,
    ...ajouts("competences"),
    ...SECTIONS.flatMap((s) => ["", s.titre, ...s.lignes, ...ajouts(s.id)]),
  ].join("\n");
}
