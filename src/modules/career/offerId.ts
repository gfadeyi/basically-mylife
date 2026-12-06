// Identifiant d'offre déterministe, au format UUID (exigé par la table Supabase `records`).
// Même source + même identifiant externe => même UUID, sur le PC, le web ou le serveur (dédoublonnage).
// Fonctionne dans le navigateur, Tauri et Deno (Web Crypto).
export async function offerId(sourceId: string, externalId: string): Promise<string> {
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-1", new TextEncoder().encode(`${sourceId}:${externalId}`))).slice(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x50; // version 5 (dérivé d'un nom)
  bytes[8] = (bytes[8] & 0x3f) | 0x80; // variante RFC 4122
  const h = [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
