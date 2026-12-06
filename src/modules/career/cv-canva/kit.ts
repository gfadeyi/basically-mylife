// Kit de candidature (serveur) : infos entreprise, réponses aux questions de l'annonce, message court,
// lettre de motivation, personnes à contacter. Même règle que le CV : rien d'inventé.
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { FACTS, MASTER } from "./master.ts";
import { PROFILS, type Categorie } from "./profiles.ts";

const MODEL = "claude-opus-5-5";

export const KitSchema = z.object({
  entreprise: z.string(),
  secteur: z.string(),
  lieu: z.string(),
  resume_entreprise: z.string(),
  poste: z.string(),
  categorie: z.enum(["dev", "reseau_support", "technico_commercial"]),
  questions: z.array(z.object({ question: z.string(), reponse: z.string() })),
  message_court: z.string(),
  lettre_motivation: z.string(),
  contacts: z.array(z.object({
    nom: z.string(),
    role: z.string(),
    email: z.string(),
    source: z.enum(["page", "a_chercher"]),
    recherche: z.string(),
  })),
  conseils: z.array(z.string()),
});
export type Kit = z.infer<typeof KitSchema>;
export type KitMode = "offre" | "spontanee";

const SYSTEM = `Tu prépares la candidature d'un étudiant en alternance (Bachelor Informatique ESGI Paris, rythme 2 jours école / 3 jours entreprise).

Règles absolues :
- Tu n'inventes rien sur le candidat : tu ne cites que des compétences, expériences, projets et chiffres présents dans <cv> et <faits>.
- Tu n'inventes rien sur l'entreprise : uniquement ce qui est écrit dans <page>. Une info absente = chaîne vide.
- contacts : source "page" seulement pour une personne nommée dans <page> (nom, rôle, e-mail si écrit). Sinon, propose 2 à 3 rôles à chercher (source "a_chercher", nom et email vides), ex. « Responsable recrutement », « Responsable informatique / DSI », « Responsable des ventes ». recherche = mots-clés pour une recherche LinkedIn (rôle + nom de l'entreprise).
- questions : les questions ou consignes explicites de l'annonce (ex. « Pourquoi nous ? », « Dites-nous en quelques mots… », « Joignez un message ») avec une réponse prête (≤ 600 caractères chacune). Liste vide s'il n'y en a pas.
- message_court : 3 à 5 phrases (≤ 600 caractères) pour un formulaire ou un message LinkedIn / e-mail, vouvoiement.
- lettre_motivation : lettre complète (≤ 2200 caractères), sans adresse ni date, structurée vous / moi / nous, vouvoiement, ton direct et concret, aucune formule creuse.
- Candidature spontanée : poste = intitulé d'alternance le plus plausible pour le profil choisi dans cette entreprise ; le message et la lettre expliquent pourquoi cette entreprise précisément.
- conseils : 1 à 3 conseils concrets (ce qu'il faut mettre en avant, ce qui manque).
- Français.`;

export async function preparerKit(
  page: string,
  opts: { mode: KitMode; categorie?: Categorie; url?: string; client?: Anthropic },
): Promise<Kit> {
  const client = opts.client ?? new Anthropic();
  const prompt = `<cv>
TITRE: ${MASTER.titre}
ACCROCHE: ${MASTER.accroche}
COMPÉTENCES:
${MASTER.competences.join("\n")}
</cv>

<faits>
${FACTS}
</faits>

<profils>
${Object.values(PROFILS).map((p) => `${p.id} : ${p.libelle}`).join("\n")}
</profils>

<page url="${opts.url ?? ""}">
${page.slice(0, 15000)}
</page>

Type : ${opts.mode === "spontanee" ? "CANDIDATURE SPONTANÉE (page de l'entreprise, pas d'offre)" : "réponse à une OFFRE"}.
${opts.categorie ? `Profil imposé : ${opts.categorie}.` : "Choisis le profil (categorie) qui correspond le mieux."}`;

  const response = await client.beta.messages.parse({
    model: MODEL,
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    thinking: { type: "adaptive" },
    output_config: { effort: "medium", format: zodOutputFormat(KitSchema) },
    system: SYSTEM,
    messages: [{ role: "user", content: prompt }],
  });
  if (response.stop_reason === "refusal") throw new Error("Requête refusée par le modèle.");
  if (!response.parsed_output) throw new Error(`Réponse illisible (stop_reason=${response.stop_reason}).`);
  return response.parsed_output;
}

export const EntretienSchema = z.object({
  pitch: z.string(),
  questions: z.array(z.object({ question: z.string(), pourquoi: z.string(), reponse: z.string() })),
  questions_a_poser: z.array(z.string()),
  a_reviser: z.array(z.object({ sujet: z.string(), conseil: z.string() })),
});
export type Entretien = z.infer<typeof EntretienSchema>;

const SYSTEM_ENTRETIEN = `Tu prépares un étudiant en alternance à un entretien pour une offre (ou une candidature spontanée) précise.
Règles absolues : les réponses ne s'appuient que sur <cv> et <faits> (aucune expérience, compétence ou chiffre inventé) ;
si l'offre demande quelque chose que le candidat n'a pas, la réponse le dit honnêtement et montre comment il compte l'apprendre.
- pitch : « Présentez-vous » en 60 à 90 secondes à l'oral (≤ 900 caractères), relié au poste.
- questions : 8 à 10 questions probables (motivation, techniques liées à l'offre, mises en situation, alternance/rythme),
  pourquoi le recruteur la pose, et une réponse rédigée à l'oral, première personne, ≤ 600 caractères, méthode STAR quand c'est une situation.
- questions_a_poser : 4 questions pertinentes à poser au recruteur sur ce poste / cette entreprise.
- a_reviser : notions de l'offre à revoir avant l'entretien (en priorité celles absentes du CV), avec un conseil concret.
Français.`;

export async function preparerEntretien(
  page: string,
  opts: { categorie?: Categorie; client?: Anthropic } = {},
): Promise<Entretien> {
  const client = opts.client ?? new Anthropic();
  const response = await client.beta.messages.parse({
    model: MODEL,
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    thinking: { type: "adaptive" },
    output_config: { effort: "medium", format: zodOutputFormat(EntretienSchema) },
    system: SYSTEM_ENTRETIEN,
    messages: [{
      role: "user",
      content: `<cv>\n${MASTER.titre}\n${MASTER.accroche}\n${MASTER.competences.join("\n")}\n</cv>\n\n<faits>\n${FACTS}\n</faits>\n\n<offre>\n${page.slice(0, 15000)}\n</offre>${opts.categorie ? `\n\nAngle de candidature : ${PROFILS[opts.categorie].libelle}.` : ""}`,
    }],
  });
  if (response.stop_reason === "refusal") throw new Error("Requête refusée par le modèle.");
  if (!response.parsed_output) throw new Error(`Réponse illisible (stop_reason=${response.stop_reason}).`);
  return response.parsed_output;
}
