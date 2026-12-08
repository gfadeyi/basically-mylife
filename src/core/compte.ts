import { db } from "./db";

/**
 * Compte auquel appartiennent les données de cet appareil (id Supabase). Absent : données créées avant toute connexion,
 * elles rejoignent le premier compte connecté. Un autre compte qui se connecte ensuite ne doit jamais les recevoir.
 */
export const COMPTE = "bml:compte";
export const compteActuel = () => { try { return localStorage.getItem(COMPTE) ?? ""; } catch { return ""; } };

/**
 * Appareil mis à jour depuis une version sans marque : les curseurs de synchro portent l'id du compte qui s'y est
 * synchronisé (« bml:lastPull:v12:Supabase:<id> »). On en déduit à qui sont les données, plutôt que de les donner au premier venu.
 */
export function compteDesCurseurs(): string {
  const ids = new Set<string>();
  for (const k of Object.keys(localStorage)) {
    const m = /^bml:last(?:Pull|Push):.*:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/.exec(k);
    if (m) ids.add(m[1]);
  }
  return ids.size === 1 ? [...ids][0] : ""; // plusieurs comptes ou aucun : impossible de trancher
}

/** Clés du localStorage gardées au changement de compte : la session Supabase et la marque du compte. */
const garder = (k: string) => k === COMPTE || k.startsWith("sb-");

/**
 * Connexion d'un compte : « meme » (rien à faire), « premier » (données locales adoptées), ou « change » :
 * les données du compte précédent sont mises de côté sur cet appareil (sauvegarde à son nom, invisible des autres),
 * puis la base, les curseurs de synchro et les réglages locaux (clé PRIM comprise) sont vidés.
 */
export async function preparerCompte(userId: string, sauvegarder: (compte: string) => Promise<unknown>): Promise<"meme" | "premier" | "change"> {
  const avant = compteActuel() || compteDesCurseurs();
  if (avant === userId) return "meme";
  if (avant) {
    await sauvegarder(avant).catch(() => {}); // sans sauvegarde possible (stockage plein) : on vide quand même, le cloud a le reste
    await db.transaction("rw", db.tables, async () => { for (const t of db.tables) await t.clear(); });
    for (const k of Object.keys(localStorage)) if (!garder(k)) localStorage.removeItem(k);
  }
  localStorage.setItem(COMPTE, userId);
  return avant ? "change" : "premier";
}
