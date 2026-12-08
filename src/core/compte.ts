import { db } from "./db";

/**
 * Compte auquel appartiennent les données de cet appareil (id Supabase). Absent : données créées avant toute connexion,
 * elles rejoignent le premier compte connecté. Un autre compte qui se connecte ensuite ne doit jamais les recevoir.
 */
export const COMPTE = "bml:compte";
export const compteActuel = () => { try { return localStorage.getItem(COMPTE) ?? ""; } catch { return ""; } };

/** Clés du localStorage gardées au changement de compte : la session Supabase et la marque du compte. */
const garder = (k: string) => k === COMPTE || k.startsWith("sb-");

/**
 * Connexion d'un compte : « meme » (rien à faire), « premier » (données locales adoptées), ou « change » :
 * les données du compte précédent sont mises de côté sur cet appareil (sauvegarde à son nom, invisible des autres),
 * puis la base, les curseurs de synchro et les réglages locaux (clé PRIM comprise) sont vidés.
 */
export async function preparerCompte(userId: string, sauvegarder: (compte: string) => Promise<unknown>): Promise<"meme" | "premier" | "change"> {
  const avant = compteActuel();
  if (avant === userId) return "meme";
  if (avant) {
    await sauvegarder(avant).catch(() => {}); // sans sauvegarde possible (stockage plein) : on vide quand même, le cloud a le reste
    await db.transaction("rw", db.tables, async () => { for (const t of db.tables) await t.clear(); });
    for (const k of Object.keys(localStorage)) if (!garder(k)) localStorage.removeItem(k);
  }
  localStorage.setItem(COMPTE, userId);
  return avant ? "change" : "premier";
}
