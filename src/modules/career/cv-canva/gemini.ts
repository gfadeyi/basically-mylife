// Appel à l'API Gemini (Google AI Studio) avec sortie JSON validée par un schéma zod. Serveur uniquement.
import { z } from "zod";

const API = "https://generativelanguage.googleapis.com/v1beta/models";
const MODELE_DEFAUT = "gemini-3.5-flash-lite";

/** Quota gratuit dépassé (HTTP 429) : le message est fait pour être affiché tel quel dans l'appli. */
export class QuotaGeminiError extends Error {}

export type Tour = { role: "user" | "model"; text: string };

const env = (nom: string): string | undefined => {
  const g = globalThis as unknown as { Deno?: { env: { get(n: string): string | undefined } }; process?: { env: Record<string, string | undefined> } };
  return g.Deno?.env.get(nom) ?? g.process?.env[nom];
};

interface ErreurApi {
  error?: { message?: string; details?: { retryDelay?: string; violations?: { quotaId?: string }[] }[] };
}

/** Traduit un refus de quota en message clair : quota du jour ou simple rafale de demandes. */
export function messageQuota(corps: ErreurApi): string {
  const details = corps.error?.details ?? [];
  const parJour = details.some((d) => d.violations?.some((v) => /PerDay/i.test(v.quotaId ?? "")));
  if (parJour) return "Quota gratuit Gemini du jour atteint. Il se recharge vers 9 h (heure de Paris) ; réessaie après.";
  const delai = details.map((d) => d.retryDelay).find(Boolean);
  const secondes = delai ? Math.ceil(parseFloat(delai)) : 60;
  return `Trop de demandes à Gemini en peu de temps (quota gratuit). Réessaie dans ${secondes} s.`;
}

/**
 * Envoie la conversation à Gemini et renvoie la réponse JSON validée par `schema`,
 * avec le texte brut (utile pour demander une correction au tour suivant).
 */
export async function genererJson<T>(schema: z.ZodType<T>, system: string, tours: Tour[]): Promise<{ data: T; texte: string }> {
  const cle = env("GEMINI_API_KEY");
  if (!cle) throw new Error("GEMINI_API_KEY non configurée (secret Supabase).");
  const { $schema: _, ...jsonSchema } = z.toJSONSchema(schema) as Record<string, unknown>;

  const res = await fetch(`${API}/${env("GEMINI_MODEL") || MODELE_DEFAUT}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": cle },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: tours.map((t) => ({ role: t.role, parts: [{ text: t.text }] })),
      generationConfig: { responseMimeType: "application/json", responseJsonSchema: jsonSchema },
    }),
  });
  const corps = await res.json().catch(() => ({}));
  if (res.status === 429) throw new QuotaGeminiError(messageQuota(corps));
  if (res.status === 503) throw new Error("Gemini est surchargé pour le moment, réessaie dans une minute.");
  if (!res.ok) throw new Error(`Gemini : erreur ${res.status}${corps?.error?.message ? ` (${corps.error.message})` : ""}.`);

  if (corps.promptFeedback?.blockReason) throw new Error("Requête refusée par le modèle.");
  const candidat = corps.candidates?.[0];
  const texte: string = (candidat?.content?.parts ?? [])
    .filter((p: { text?: string; thought?: boolean }) => p.text && !p.thought)
    .map((p: { text: string }) => p.text)
    .join("");
  if (candidat?.finishReason === "SAFETY") throw new Error("Requête refusée par le modèle.");
  try {
    return { data: schema.parse(JSON.parse(texte)), texte };
  } catch {
    throw new Error(`Réponse de Gemini illisible (fin : ${candidat?.finishReason ?? "inconnue"}).`);
  }
}
