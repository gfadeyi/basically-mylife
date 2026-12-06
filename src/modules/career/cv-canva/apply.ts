import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import type { PlanCv } from "./plan.ts";

const MODEL = "claude-opus-5-5";
/** HYPOTHÈSE : URL publique du serveur MCP Canva (https://www.canva.dev/docs/mcp/). */
export const CANVA_MCP_URL_DEFAUT = "https://mcp.canva.com/mcp";

const ResultatSchema = z.object({
  design_id: z.string(),
  edit_url: z.string(),
  appliquees: z.number(),
  echecs: z.array(z.string()),
  enregistre: z.boolean(),
  pdf_url: z.string().optional(),
});
export type ResultatCanva = z.infer<typeof ResultatSchema>;

const SYSTEM = `Tu exécutes un plan d'adaptation de CV dans Canva avec les outils Canva, sans rien improviser.
1. copy-design sur source_design_id. Ne modifie JAMAIS le design source.
2. read-design sur la copie avec open_transaction=true et fields ["design_content"] pour obtenir les locator_id des textes.
3. edit-design (finalize "keep_open", page_index 1) : update_title avec nom_copie, puis applique les modifications DANS L ORDRE DONNÉ, une par une : find_and_replace_text sur l élément qui contient exactement le texte "find" (relis le contenu de la transaction si besoin, les marqueurs ⟦CVn⟧ sont temporaires et doivent tous avoir disparu à la fin). Si un "find" est introuvable, note-le dans echecs et continue.
4. Vérifie la mise en page dans le document renvoyé : si un bloc de texte modifié est devenu plus haut qu'avant au point de chevaucher l'élément suivant (top + height > top du suivant), ajoute « chevauchement : <section> » dans echecs et appelle edit-design avec finalize "cancel" au lieu d'enregistrer.
5. Si l'instruction dit ENREGISTRER et qu'il n'y a aucun chevauchement, appelle edit-design avec finalize "commit". Sinon appelle edit-design avec finalize "cancel" (mode test).
6. Seulement si c'est enregistré : export-design de la copie au format {"type":"pdf","size":"a4"} et récupère l'URL de téléchargement.
Termine par un objet JSON seul, sans texte autour : {"design_id","edit_url","appliquees","echecs","enregistre","pdf_url"} (pdf_url absent si pas d'export).`;

/**
 * Crée la copie adaptée du CV dans Canva via le connecteur MCP Canva.
 * À n'appeler qu'après validation de l'aperçu par l'utilisateur (bouton « Créer le CV » du hub).
 *
 * @param canvaToken jeton OAuth Canva de l'utilisateur pour le serveur MCP Canva.
 *        HYPOTHÈSE : obtenu via le flux OAuth de Canva et stocké côté serveur (jamais dans le client Tauri).
 * @param enregistrer false = répétition (copie créée, modifications annulées) ; true = modifications enregistrées.
 */
export async function appliquerDansCanva(
  plan: PlanCv,
  canvaToken: string,
  opts: { enregistrer: boolean; client?: Anthropic; mcpUrl?: string },
): Promise<ResultatCanva> {
  const contenu = `${opts.enregistrer ? "ENREGISTRER" : "TEST (annuler à la fin)"}\n<plan>\n${JSON.stringify(
    { source_design_id: plan.source_design_id, nom_copie: plan.nom_copie, modifications: plan.edits },
    null,
    2,
  )}\n</plan>`;
  return ResultatSchema.parse(await executerCanva(SYSTEM, contenu, canvaToken, opts));
}

const PdfSchema = z.object({ pdf_url: z.string() });

/** Exporte une copie de CV en PDF (A4) et renvoie l'URL de téléchargement (valable quelques heures). */
export async function exporterPdf(
  designId: string,
  canvaToken: string,
  opts: { client?: Anthropic; mcpUrl?: string } = {},
): Promise<string> {
  const sys = `Exporte le design Canva indiqué en PDF avec export-design (format {"type":"pdf","size":"a4"}), sans le modifier.
Termine par un objet JSON seul : {"pdf_url": "<url de téléchargement>"}.`;
  return PdfSchema.parse(await executerCanva(sys, `design_id : ${designId}`, canvaToken, opts)).pdf_url;
}

/** Boucle d'outils MCP Canva exécutée côté API ; renvoie le JSON final du modèle. */
async function executerCanva(
  system: string,
  contenu: string,
  canvaToken: string,
  opts: { client?: Anthropic; mcpUrl?: string },
): Promise<unknown> {
  const client = opts.client ?? new Anthropic();
  const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: "user", content: contenu }];

  // Le serveur exécute la boucle d'outils MCP ; on relance tant qu'il signale une pause.
  for (let tour = 0; tour < 5; tour++) {
    const stream = client.beta.messages.stream({
      model: MODEL,
      max_tokens: 32000,
      betas: ["mcp-client-2025-11-20", "server-side-fallback-2026-07-01"],
      fallbacks: "default",
      thinking: { type: "adaptive" },
      output_config: { effort: "medium" },
      system,
      mcp_servers: [{ type: "url", url: opts.mcpUrl ?? CANVA_MCP_URL_DEFAUT, name: "canva", authorization_token: canvaToken }],
      tools: [{ type: "mcp_toolset", mcp_server_name: "canva" }],
      messages,
    });
    const msg = await stream.finalMessage();

    if (msg.stop_reason === "pause_turn") {
      messages.push({ role: "assistant", content: msg.content });
      continue;
    }
    if (msg.stop_reason === "refusal") throw new Error("Requête refusée par le modèle.");

    const texte = msg.content
      .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
      .map((b) => b.text)
      .join("");
    return JSON.parse(texte.slice(texte.indexOf("{"), texte.lastIndexOf("}") + 1));
  }
  throw new Error("Canva : trop de relances, opération interrompue.");
}
