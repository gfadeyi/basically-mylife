// Mises à jour : règles pures, testées par scripts/check-hub.ts.

/** Script principal d'une page index.html (son nom change à chaque déploiement). Pur. */
export const scriptPrincipal = (html: string) => /<script[^>]*\ssrc="([^"]*assets\/[^"]+\.js)"/.exec(html)?.[1] ?? null;

/** Message lisible pour une erreur de vérification ou d'installation. Pur. */
export function messageMaj(e: unknown): string {
  const m = e instanceof Error ? e.message : String(e ?? "");
  if (/download request failed with status: 404/i.test(m)) return "L'installeur de cette version est introuvable sur le serveur : réessaie dans quelques minutes, ou installe la dernière version depuis le site.";
  if (/not (found|allowed|initialized)|unknown plugin|plugin .*updater/i.test(m)) return "Cette version a été compilée sans mise à jour automatique : installe la dernière version depuis le site.";
  if (/network|fetch|dns|connect|timed? ?out|offline|request/i.test(m)) return "Serveur de mise à jour injoignable : vérifie la connexion puis réessaie.";
  if (/signature/i.test(m)) return "La mise à jour téléchargée n'a pas une signature valide : elle n'a pas été installée.";
  return m || "Erreur inconnue.";
}

/** Date du build web, lisible (« 8 déc. 2026 à 15:41 »). */
export function dateDuBuild(id: string): string | null {
  const t = parseInt(id, 36);
  if (!Number.isFinite(t) || t < 1e12) return null;
  return new Date(t).toLocaleString("fr-FR", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

