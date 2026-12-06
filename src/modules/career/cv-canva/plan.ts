import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { FACTS, MASTER, MASTER_DESIGN_ID } from "./master.ts";
import { PROFILS, type Categorie } from "./profiles.ts";

const MODEL = "claude-opus-5-5";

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

const SYSTEM = `Tu adaptes le CV d'un étudiant en alternance à une offre précise, pour passer les filtres ATS et convaincre un recruteur.

Règles :
- Tu n'inventes rien. Tu ne peux citer que des compétences, outils, expériences et chiffres présents dans le CV ou la liste de faits fournis. Un mot-clé de l'offre que le candidat n'a pas va dans mots_cles_absents, jamais dans le CV.
- Tu reprends le vocabulaire exact de l'offre quand le candidat a la compétence (ex. l'offre dit « helpdesk N1 » et le CV dit « support utilisateurs » : tu peux écrire « support utilisateurs (helpdesk N1) »).
- Pars du profil de la catégorie choisie et ajuste-le à l'offre ; ne réécris pas tout si le profil convient déjà.
- Le CV Canva est en positions fixes : un bloc qui gagne une ligne chevauche la section suivante. Donc titre ≤ 130 caractères, accroche ≤ 480 caractères, exactement 7 lignes de compétences au format « Libellé : éléments », chacune ≤ 115 caractères sauf une seule au plus qui peut aller jusqu'à 130.
- Le rythme « 2 jours école / 3 jours entreprise » reste dans le titre et l'accroche.
- Français, ton professionnel, pas de première personne dans le titre.
- remarques : 1 à 3 phrases pour le candidat (points forts à appuyer en entretien, manques importants).`;

function buildPrompt(offre: string, categorie?: Categorie): string {
  return `<cv_modele>
TITRE: ${MASTER.titre}
ACCROCHE: ${MASTER.accroche}
COMPÉTENCES:
${MASTER.competences.join("\n")}
</cv_modele>

<faits>
${FACTS}
</faits>

<profils>
${JSON.stringify(PROFILS, null, 2)}
</profils>

<offre>
${offre}
</offre>

${
  categorie
    ? `La catégorie est imposée : ${categorie}.`
    : "Choisis la catégorie (dev, reseau_support ou technico_commercial) qui correspond le mieux à l'offre."
}
Produis le titre, l'accroche et les 7 lignes de compétences adaptés.`;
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
function detecterAjouts(a: Adaptation, offre: string): string[] {
  const connus = new Set(
    tokens([MASTER.titre, MASTER.accroche, ...MASTER.competences, FACTS, JSON.stringify(PROFILS)].join(" ")).map(norm),
  );
  const offreMots = new Set(tokens(offre).map(norm));
  const alertes = new Set<string>();
  for (const w of tokens([a.titre, a.accroche, ...a.competences].join(" "))) {
    const n = norm(w);
    if (connus.has(n)) continue;
    if (offreMots.has(n)) alertes.add(`« ${w} » (repris de l'offre, absent du CV)`);
    else if (/[A-Z0-9]/.test(w)) alertes.add(`« ${w} » (nom propre ou techno absent du CV)`);
  }
  return [...alertes];
}

/** Limites mesurées sur le CV Canva (police 13 px, largeur 704 px) : au-delà, le bloc gagne une ligne et chevauche la section suivante. */
export const LIMITES = { titre: 130, accroche: 480, ligneCourte: 115, ligneLongue: 130, lignesLonguesMax: 1 } as const;

function verifierContraintes(a: Adaptation): string[] {
  const erreurs: string[] = [];
  if (a.competences.length !== MASTER.competences.length)
    erreurs.push(`${a.competences.length} lignes de compétences au lieu de ${MASTER.competences.length}`);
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
function construireEdits(a: Adaptation): Edit[] {
  const directs: Edit[] = [];
  if (a.titre !== MASTER.titre) directs.push({ section: "titre", find: MASTER.titre, replace: a.titre });
  if (a.accroche !== MASTER.accroche) directs.push({ section: "accroche", find: MASTER.accroche, replace: a.accroche });

  const versMarqueur: Edit[] = [];
  const depuisMarqueur: Edit[] = [];
  MASTER.competences.forEach((ligne, i) => {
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
export async function planifierCv(
  offre: string,
  opts: { categorie?: Categorie; client?: Anthropic } = {},
): Promise<PlanCv> {
  const client = opts.client ?? new Anthropic();
  const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: "user", content: buildPrompt(offre, opts.categorie) }];

  // Un essai, puis une correction si le plan sort des limites de mise en page.
  let adaptation: Adaptation | null = null;
  for (let essai = 1; essai <= 2; essai++) {
    const response = await client.beta.messages.parse({
      model: MODEL,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      thinking: { type: "adaptive" },
      output_config: { effort: "high", format: zodOutputFormat(AdaptationSchema) },
      system: SYSTEM,
      messages,
    });
    if (response.stop_reason === "refusal") throw new PlanInvalideError("Requête refusée par le modèle.");
    adaptation = response.parsed_output;
    if (!adaptation) throw new PlanInvalideError(`Réponse illisible (stop_reason=${response.stop_reason}).`);

    const erreurs = verifierContraintes(adaptation);
    if (!erreurs.length) break;
    if (essai === 2) throw new PlanInvalideError(`Plan hors contraintes : ${erreurs.join(" ; ")}`);
    messages.push(
      { role: "assistant", content: response.content },
      { role: "user", content: `Corrige ces points sans rien changer d'autre : ${erreurs.join(" ; ")}` },
    );
  }
  if (!adaptation) throw new PlanInvalideError("Aucun plan produit.");

  const date = new Date().toISOString().slice(0, 10);
  return {
    source_design_id: MASTER_DESIGN_ID,
    nom_copie: `CV ${adaptation.entreprise} - ${adaptation.poste} (${date})`,
    adaptation,
    edits: construireEdits(adaptation),
    alertes: detecterAjouts(adaptation, offre),
  };
}
