// Import d'un CV quelconque (PDF, DOCX, texte…) dans Mon CV : texte brut -> brouillon de CV modèle à relire.
// Règle : rien d'inventé. Chaque champ vient du texte lu, sinon il reste vide et l'aperçu le signale.
import { z } from "zod";
import { genererJson } from "./gemini.ts";
import { LIMITES } from "./plan.ts";
import { SECTION_IDS, TITRES_SECTIONS, type ModeleCv, type SectionId } from "./modele.ts";

export type Champ = "nom" | "coordonnees" | "titre" | "accroche" | "competences" | SectionId;
export type Alertes = Partial<Record<Champ, string>>;

/** Compétences : 7 lignes au plus, ≤ 115 caractères chacune sauf une seule jusqu'à 130 (le bloc Canva déborderait). */
export const COMPETENCES_MAX = 7;
export function limitesCompetences(lignes: string[]): string | null {
  if (lignes.length > COMPETENCES_MAX) return `${lignes.length} lignes de compétences : ${COMPETENCES_MAX} au maximum.`;
  const trop = lignes.findIndex((l) => l.length > LIMITES.ligneLongue);
  if (trop >= 0) return `Compétence ${trop + 1} trop longue (${lignes[trop].length} caractères, ${LIMITES.ligneLongue} au maximum).`;
  const longues = lignes.filter((l) => l.length > LIMITES.ligneCourte).length;
  if (longues > LIMITES.lignesLonguesMax) return `${longues} compétences dépassent ${LIMITES.ligneCourte} caractères : une seule peut aller jusqu'à ${LIMITES.ligneLongue}.`;
  return null;
}

// --- découpage sans IA : par titres reconnus ---

type Cible = "accroche" | "competences" | "langues" | SectionId;
const TITRES: [RegExp, Cible][] = [
  [/^(profil|resume|a propos|objectif|presentation)( professionnel)?$/, "accroche"],
  [/^(competences|skills|savoir-faire)( cles| techniques| professionnelles)?$/, "competences"],
  [/^(experiences?|parcours)( professionnelles?)?$/, "experiences"],
  [/^projets?( personnels| realises| academiques)?$/, "projets"],
  [/^(formations?|diplomes?|etudes|education|cursus)$/, "formation"],
  [/^(centres? d.interets?|loisirs|interets|hobbies)$/, "centres_interet"],
  [/^langues?$/, "langues"],
];
const sansAccents = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "");
const cibleDuTitre = (l: string): Cible | undefined => {
  if (l.length > 40) return undefined;
  const n = sansAccents(l).toLowerCase().replace(/[:#*]/g, "").replace(/\s+/g, " ").trim();
  return TITRES.find(([r]) => r.test(n))?.[1];
};
const COORDONNEE = /@|\+?\d[\d .]{7,}\d|linkedin|github|https?:|www\./i;
const PUCE = /^[•▪●◦■*-]\s*/;

/** Recolle les lignes coupées par la mise en page (suite en minuscule) ; les puces deviennent « - ». */
function recoller(lignes: string[]): string[] {
  const out: string[] = [];
  for (const l of lignes) {
    if (PUCE.test(l)) out.push(`- ${l.replace(PUCE, "")}`);
    else if (out.length && /^[a-zà-ÿ(&,]/.test(l)) out[out.length - 1] += ` ${l}`;
    else out.push(l);
  }
  return out;
}

/** Mode secours sans IA : le texte est rangé sous les titres qu'on reconnaît, sans rien réécrire. */
export function decouperParTitres(texte: string): ModeleCv {
  const lignes = texte.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const blocs = new Map<Cible | "entete", { titre: string; lignes: string[] }>([["entete", { titre: "", lignes: [] }]]);
  let courant: Cible | "entete" = "entete";
  for (const l of lignes) {
    const c = cibleDuTitre(l);
    if (c && !blocs.has(c)) { courant = c; blocs.set(c, { titre: l.replace(/[:#*]/g, "").trim(), lignes: [] }); }
    else blocs.get(courant)!.lignes.push(l);
  }
  const entete = blocs.get("entete")!.lignes;
  const [nom = "", ...reste] = entete;
  const competences = recoller(blocs.get("competences")?.lignes ?? []).map((l) => l.replace(/^- /, ""));
  const langues = blocs.get("langues");
  if (langues?.lignes.length) competences.push(`${langues.titre} : ${langues.lignes.join(", ")}`);
  return {
    designId: "", nom, contexte: "",
    coordonnees: reste.filter((l) => COORDONNEE.test(l)).join(" • "),
    titre: reste.filter((l) => !COORDONNEE.test(l)).join(" "),
    accroche: (blocs.get("accroche")?.lignes ?? []).join(" "),
    competences,
    sections: SECTION_IDS.flatMap((id) => {
      const b = blocs.get(id);
      return b?.lignes.length ? [{ id, titre: b.titre.toUpperCase(), lignes: recoller(b.lignes) }] : [];
    }),
    profils: {},
  };
}

// --- contrôle : tout doit venir du texte ---

// mots seuls (sans ponctuation ni casse) : une puce, une virgule ou un retour à la ligne de mise en page ne comptent pas
const mots = (s: string) => ` ${(sansAccents(s).toLowerCase().match(/[\p{L}\p{N}@]+/gu) ?? []).join(" ")} `;

/** Vide chaque champ (ou retire chaque ligne) qu'on ne retrouve pas tel quel dans le texte lu. */
export function garderLeTexte(b: ModeleCv, source: string): { m: ModeleCv; alertes: Alertes } {
  const src = mots(source);
  const vient = (s: string) => !s.trim() || src.includes(mots(s.replace(/^- /, "")));
  const alertes: Alertes = {};
  const texte = (c: Champ, s: string) => { if (vient(s)) return s; alertes[c] = "Retiré : introuvable tel quel dans le CV lu."; return ""; };
  const filtre = (c: Champ, l: string[]) => {
    const ok = l.filter(vient);
    if (ok.length < l.length) alertes[c] = `${l.length - ok.length} ligne(s) retirée(s) : introuvables telles quelles dans le CV lu.`;
    return ok;
  };
  const m: ModeleCv = {
    ...b,
    nom: texte("nom", b.nom), coordonnees: texte("coordonnees", b.coordonnees), contexte: "",
    titre: texte("titre", b.titre), accroche: texte("accroche", b.accroche),
    competences: filtre("competences", b.competences),
    // titre de section introuvable dans le texte : titre par défaut plutôt qu'un titre inventé
    sections: b.sections.map((s) => ({ ...s, titre: vient(s.titre) && s.titre.trim() ? s.titre : TITRES_SECTIONS[s.id], lignes: filtre(s.id, s.lignes) }))
      .filter((s) => s.lignes.length),
  };
  return { m, alertes };
}

/** Champs vides ou à revoir, affichés dans l'aperçu avant d'enregistrer. */
export function controler(m: ModeleCv, deja: Alertes = {}): Alertes {
  const a: Alertes = { ...deja };
  const vide = (c: Champ, v: string | string[]) => { if (!v.length) a[c] ??= "Vide : à compléter (absent du texte lu)."; };
  vide("nom", m.nom); vide("titre", m.titre);
  if (m.nom.length > 80) a.nom = `Nom trop long (${m.nom.length} caractères, 80 au maximum) : le début du CV a sans doute été mal lu.`; vide("accroche", m.accroche); vide("competences", m.competences);
  if (m.titre.length > LIMITES.titre) a.titre = `Titre long (${m.titre.length} caractères, ${LIMITES.titre} tiennent sur le CV).`;
  if (m.accroche.length > LIMITES.accroche) a.accroche = `Accroche longue (${m.accroche.length} caractères, ${LIMITES.accroche} tiennent sur le CV).`;
  if (m.coordonnees.length > 200) a.coordonnees = `Coordonnées trop longues (${m.coordonnees.length} caractères, 200 au maximum).`;
  const l = limitesCompetences(m.competences);
  if (l) a.competences = l;
  return a;
}

// --- structuration par Gemini (serveur : fonction cv-adapt, action « structurer ») ---

export const TEXTE_MAX = 20_000;
export const StructureSchema = z.object({
  nom: z.string(), coordonnees: z.string(), titre: z.string(), accroche: z.string(),
  competences: z.array(z.string()).max(20),
  sections: z.array(z.object({ id: z.enum(SECTION_IDS), titre: z.string(), lignes: z.array(z.string()).max(60) })).max(SECTION_IDS.length),
});
export type Structure = z.infer<typeof StructureSchema>;

const CONSIGNES = `Tu ranges le texte brut d'un CV dans des champs. RÈGLE ABSOLUE : recopie le texte au mot près.
Ne reformule pas, ne corrige pas, ne traduis pas, ne résume pas, n'ajoute rien. Si une information n'est pas dans le texte, laisse le champ vide ("" ou []).
- nom : le nom de la personne, tel qu'écrit.
- coordonnees : ville, téléphone, e-mail, liens (LinkedIn, GitHub, site), séparés par « • ».
- titre : l'intitulé sous le nom (poste visé, spécialités).
- accroche : le paragraphe de profil / présentation, en un seul texte.
- competences : une entrée par ligne ou paragraphe du bloc compétences (et langues), au format du CV (« Libellé : éléments » s'il est utilisé).
- sections : experiences, projets, formation, centres_interet ; titre = le titre de la section tel qu'écrit ; lignes = une entrée par ligne du CV, les puces commencent par « - ».
Les lignes coupées par la mise en page sont recollées ; l'ordre du CV est gardé.`;

export async function structurerCv(texte: string): Promise<Structure> {
  const { data } = await genererJson(StructureSchema, CONSIGNES, [{ role: "user", text: texte.slice(0, TEXTE_MAX) }]);
  return data;
}

/** Réponse de Gemini -> brouillon contrôlé (rien gardé qui ne soit dans le texte). */
export function depuisStructure(s: Structure, source: string): { m: ModeleCv; alertes: Alertes } {
  const net = (x: string) => x.trim();
  const b: ModeleCv = {
    designId: "", contexte: "", profils: {},
    nom: net(s.nom), coordonnees: net(s.coordonnees), titre: net(s.titre), accroche: net(s.accroche),
    competences: s.competences.map(net).filter(Boolean),
    sections: s.sections.filter((x, i, t) => t.findIndex((y) => y.id === x.id) === i)
      .map((x) => ({ id: x.id, titre: net(x.titre).slice(0, 80), lignes: x.lignes.map(net).filter(Boolean) })),
  };
  return garderLeTexte(b, source);
}
