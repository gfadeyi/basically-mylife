import { z } from "zod";
import { genererJson, type Tour } from "./gemini.ts";
import { CATEGORIES, faits, LIBELLES, profil, type Categorie, type ModeleCv } from "./modele.ts";

/** Ce que le modèle renvoie pour une offre. */
const AdaptationSchema = z.object({
  categorie: z.enum(["dev", "reseau_support", "technico_commercial"]),
  entreprise: z.string(),
  poste: z.string(),
  mots_cles_offre: z.array(z.string()),
  mots_cles_couverts: z.array(z.string()),
  mots_cles_absents: z.array(z.string()),
  titre: z.string(),
  accroche: z.string(),
  competences: z.array(z.string()),
  suggestions: z.array(z.object({
    section: z.enum(["competences", "experiences", "projets", "formation", "centres_interet"]),
    texte: z.string(),
    a_verifier: z.boolean(),
  })),
  remarques: z.string(),
});
export type Adaptation = z.infer<typeof AdaptationSchema>;

export interface Edit {
  section: "titre" | "accroche" | "competences";
  find: string;
  replace: string;
}

export interface PlanCv {
  source_design_id: string;
  nom_copie: string;
  adaptation: Adaptation;
  edits: Edit[];
  /** Mots du texte proposé absents du CV : à relire, c'est là qu'une invention se cacherait. */
  alertes: string[];
}

const SYSTEM = `Tu adaptes le CV d'un candidat (sa situation est dans <contexte>) à une offre précise, pour passer les filtres ATS et convaincre un recruteur.

Règles :
- Tu n'inventes rien. Tu ne peux citer que des compétences, outils, expériences et chiffres présents dans le CV ou la liste de faits fournis. Un mot-clé de l'offre que le candidat n'a pas va dans mots_cles_absents, jamais dans le CV.
- Tu reprends le vocabulaire exact de l'offre quand le candidat a la compétence (ex. l'offre dit « helpdesk N1 » et le CV dit « support utilisateurs » : tu peux écrire « support utilisateurs (helpdesk N1) »).
- Pars du profil de la catégorie choisie et ajuste-le à l'offre ; ne réécris pas tout si le profil convient déjà.
- Le CV Canva est en positions fixes : un bloc qui gagne une ligne chevauche la section suivante. Donc titre ≤ 130 caractères, accroche ≤ 480 caractères, exactement autant de lignes de compétences que le modèle, au format « Libellé : éléments », chacune ≤ 115 caractères sauf une seule au plus qui peut aller jusqu'à 130.
- Ce que le <contexte> impose (rythme d'alternance, disponibilité) reste dans le titre et l'accroche.
- Français, ton professionnel, pas de première personne dans le titre.
- suggestions : 0 à 6 lignes à AJOUTER au CV pour cette offre, chacune rattachée à une section (competences, experiences, projets, formation, centres_interet). Elles reformulent ou mettent en avant ce que le candidat a déjà fait, avec le vocabulaire de l'offre ; pour experiences, commence par le poste concerné (ex. « Vendeur Boutique X : … »). Ne répète pas une ligne déjà présente. a_verifier = true dès qu'une suggestion s'appuie sur un outil, une tâche ou un fait absent du CV et des faits ; sinon false.
- remarques : 1 à 3 phrases pour le candidat (points forts à appuyer en entretien, manques importants).`;

const profils = (m: ModeleCv) => Object.fromEntries(CATEGORIES.map((c) => [c, { libelle: LIBELLES[c], ...profil(m, c) }]));

function buildPrompt(offre: string, m: ModeleCv, categorie?: Categorie): string {
  return `<contexte>
${m.contexte}
</contexte>

<cv_modele>
NOM: ${m.nom}
${m.coordonnees}
TITRE: ${m.titre}
ACCROCHE: ${m.accroche}
COMPÉTENCES (${m.competences.length} lignes):
${m.competences.join("\n")}
</cv_modele>

<faits>
${faits(m)}
</faits>

<profils>
${JSON.stringify(profils(m), null, 2)}
</profils>

<offre>
${offre}
</offre>

${
  categorie
    ? `La catégorie est imposée : ${categorie}.`
    : "Choisis la catégorie (dev, reseau_support ou technico_commercial) qui correspond le mieux à l'offre."
}
Produis le titre, l'accroche et les ${m.competences.length} lignes de compétences adaptés.`;
}

const STOPWORDS = new Set(
  "les des une dans pour avec par sur aux est son ses mes nos vos leur plus être avoir tout tous très bien entre afin ainsi dont chez sous selon jours école entreprise".split(" "),
);
const norm = (w: string) => w.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const tokens = (s: string) =>
  s
    .split(/[^\p{L}\p{N}+#/-]+/u)
    .map((w) => w.replace(/^[-/]+|[-/]+$/g, ""))
    .filter((w) => w.length > 2 && !STOPWORDS.has(norm(w)));

/**
 * Repère ce qui pourrait être une invention : mots repris de l'offre mais absents du CV,
 * et noms propres / technos (majuscule ou chiffre) absents du CV.
 */
export function detecterAjouts(texte: string, offre: string, m: ModeleCv): string[] {
  const connus = new Set(
    tokens([m.titre, m.accroche, ...m.competences, faits(m), JSON.stringify(m.profils)].join(" ")).map(norm),
  );
  const offreMots = new Set(tokens(offre).map(norm));
  const alertes = new Set<string>();
  for (const w of tokens(texte)) {
    const n = norm(w);
    if (connus.has(n)) continue;
    if (offreMots.has(n)) alertes.add(`« ${w} » (repris de l'offre, absent du CV)`);
    else if (/[A-Z0-9]/.test(w)) alertes.add(`« ${w} » (nom propre ou techno absent du CV)`);
  }
  return [...alertes];
}

/** Limites mesurées sur le CV Canva (police 13 px, largeur 704 px) : au-delà, le bloc gagne une ligne et chevauche la section suivante. */
export const LIMITES = { titre: 130, accroche: 480, ligneCourte: 115, ligneLongue: 130, lignesLonguesMax: 1 } as const;

function verifierContraintes(a: Adaptation, m: ModeleCv): string[] {
  const erreurs: string[] = [];
  if (a.competences.length !== m.competences.length)
    erreurs.push(`${a.competences.length} lignes de compétences au lieu de ${m.competences.length}`);
  if (a.titre.length > LIMITES.titre) erreurs.push(`titre trop long (${a.titre.length} car.)`);
  if (a.accroche.length > LIMITES.accroche) erreurs.push(`accroche trop longue (${a.accroche.length} car.)`);
  a.competences.forEach((l, i) => {
    if (l.length > LIMITES.ligneLongue) erreurs.push(`compétence ${i + 1} trop longue (${l.length} car.)`);
  });
  const longues = a.competences.filter((l) => l.length > LIMITES.ligneCourte).length;
  if (longues > LIMITES.lignesLonguesMax)
    erreurs.push(`${longues} lignes de compétences sur 2 lignes (max ${LIMITES.lignesLonguesMax}) : le bloc déborderait`);
  return erreurs;
}

/**
 * Les lignes de compétences peuvent changer de place : remplacer directement la ligne 1 par
 * le texte de la ligne 4 créerait un doublon que le remplacement suivant toucherait aussi.
 * On passe donc par des marqueurs uniques : ligne -> ⟦CV1⟧, puis ⟦CV1⟧ -> nouveau texte.
 */
function construireEdits(a: Adaptation, m: ModeleCv): Edit[] {
  const directs: Edit[] = [];
  if (a.titre !== m.titre) directs.push({ section: "titre", find: m.titre, replace: a.titre });
  if (a.accroche !== m.accroche) directs.push({ section: "accroche", find: m.accroche, replace: a.accroche });

  const versMarqueur: Edit[] = [];
  const depuisMarqueur: Edit[] = [];
  m.competences.forEach((ligne, i) => {
    const nouvelle = a.competences[i];
    if (!nouvelle || nouvelle === ligne) return;
    const marqueur = `⟦CV${i + 1}⟧`;
    versMarqueur.push({ section: "competences", find: ligne, replace: marqueur });
    depuisMarqueur.push({ section: "competences", find: marqueur, replace: nouvelle });
  });
  return [...directs, ...versMarqueur, ...depuisMarqueur];
}

export class PlanInvalideError extends Error {}

/**
 * Analyse une offre et renvoie le plan d'adaptation du CV, sans toucher à Canva.
 * @param categorie à passer si le tracker connaît déjà la catégorie de l'offre.
 */
export async function planifierCv(offre: string, m: ModeleCv, opts: { categorie?: Categorie } = {}): Promise<PlanCv> {
  const tours: Tour[] = [{ role: "user", text: buildPrompt(offre, m, opts.categorie) }];

  // Un essai, puis une correction si le plan sort des limites de mise en page.
  let adaptation: Adaptation | null = null;
  for (let essai = 1; essai <= 2; essai++) {
    const { data, texte } = await genererJson(AdaptationSchema, SYSTEM, tours);
    adaptation = data;

    const erreurs = verifierContraintes(adaptation, m);
    if (!erreurs.length) break;
    if (essai === 2) throw new PlanInvalideError(`Plan hors contraintes : ${erreurs.join(" ; ")}`);
    tours.push(
      { role: "model", text: texte },
      { role: "user", text: `Corrige ces points sans rien changer d'autre : ${erreurs.join(" ; ")}` },
    );
  }
  if (!adaptation) throw new PlanInvalideError("Aucun plan produit.");
  return finaliserPlan(adaptation, offre, m);
}

/** Même suite pour Gemini et pour une réponse collée : contrôle anti-invention, puis plan. */
function finaliserPlan(a: Adaptation, offre: string, m: ModeleCv): PlanCv {
  // On ne se fie pas qu'au modèle : un mot absent du CV suffit à marquer la suggestion « à vérifier ».
  a.suggestions = a.suggestions.map((s) => ({ ...s, a_verifier: s.a_verifier || detecterAjouts(s.texte, offre, m).length > 0 }));

  const date = new Date().toISOString().slice(0, 10);
  return {
    source_design_id: m.designId,
    nom_copie: `CV ${a.entreprise} - ${a.poste} (${date})`,
    adaptation: a,
    edits: construireEdits(a, m),
    alertes: detecterAjouts([a.titre, a.accroche, ...a.competences].join(" "), offre, m),
  };
}

/** Mode secours sans API : prompt complet à coller dans une IA du navigateur (mêmes règles que cv-adapt). */
export function promptManuel(offre: string, m: ModeleCv, categorie?: Categorie): string {
  const { $schema: _, ...schema } = z.toJSONSchema(AdaptationSchema) as Record<string, unknown>;
  return `${SYSTEM}

${buildPrompt(offre, m, categorie)}

Réponds UNIQUEMENT avec un objet JSON valide conforme au schéma ci-dessous : aucun texte avant ou après, pas de bloc de code.
${JSON.stringify(schema, null, 2)}`;
}

/** Valide la réponse collée comme une réponse Gemini (schéma + limites), puis applique le même contrôle anti-invention. */
export function planDepuisReponse(reponse: string, offre: string, m: ModeleCv): PlanCv {
  // Les IA du navigateur entourent souvent le JSON de texte ou de ```json : on garde du premier { au dernier }.
  const debut = reponse.indexOf("{");
  const fin = reponse.lastIndexOf("}");
  if (debut < 0 || fin < debut) throw new PlanInvalideError("Aucun JSON trouvé dans la réponse collée.");
  let brut: unknown;
  try { brut = JSON.parse(reponse.slice(debut, fin + 1)); }
  catch { throw new PlanInvalideError("JSON illisible : vérifie que la réponse est complète."); }
  const r = AdaptationSchema.safeParse(brut);
  if (!r.success)
    throw new PlanInvalideError(`Format incorrect : ${r.error.issues.slice(0, 3).map((i) => `${i.path.join(".") || "racine"} ${i.message}`).join(" ; ")}`);
  const erreurs = verifierContraintes(r.data, m);
  if (erreurs.length) throw new PlanInvalideError(`Hors limites : ${erreurs.join(" ; ")}. Demande à l'IA de corriger ces points.`);
  return finaliserPlan(r.data, offre, m);
}
