import { useEffect, useState } from "react";
import { supabase } from "./supabase";
import type { Role } from "./modulesActifs";
export { modulesActifs, OBLIGATOIRES_PROPRIO, type Role } from "./modulesActifs";

// Rôle gardé sur l'appareil : connu hors ligne et dès l'ouverture (vidé au changement de compte avec le reste).
const ROLE = "bml:role";
export const roleEnCache = (): Role | null => { try { const r = localStorage.getItem(ROLE); return r === "owner" || r === "user" ? r : null; } catch { return null; } };

export interface Profil { role: Role | null; displayName: string }

/**
 * Profil du compte connecté (table « profiles », voir supabase/comptes.sql).
 * - session pas encore lue (`pret` faux) : rôle en cache, pour ne pas faire clignoter les modules du propriétaire ;
 * - sans compte : rôle inconnu (null) et cache effacé ;
 * - table absente sur le serveur (comptes.sql pas exécuté) : seul le propriétaire a pu se connecter (pas d'invitations
 *   possibles), il est traité comme tel, sans mise en cache.
 */
export function useProfil(userId: string | undefined, pret: boolean): Profil & { renommer: (nom: string) => Promise<string | null> } {
  const [p, setP] = useState<Profil>({ role: roleEnCache(), displayName: "" });
  useEffect(() => {
    if (!pret) return;
    if (!supabase || !userId) {
      try { localStorage.removeItem(ROLE); } catch { /* rien */ }
      setP({ role: null, displayName: "" });
      return;
    }
    setP({ role: roleEnCache(), displayName: "" }); // nouveau compte : rien de l'ancien (son cache a été vidé)
    let stop = false;
    void supabase.from("profiles").select("display_name, role").eq("user_id", userId).maybeSingle().then(({ data, error }) => {
      if (stop) return;
      const absente = error && /PGRST205|42P01|does not exist|schema cache/i.test(`${error.code} ${error.message}`);
      const lu: Role | null = data ? (data.role === "owner" ? "owner" : "user") : null;
      const role = lu ?? (absente ? "owner" : roleEnCache());
      if (lu) try { localStorage.setItem(ROLE, lu); } catch { /* cache facultatif */ }
      setP({ role, displayName: data?.display_name ?? "" });
    });
    return () => { stop = true; };
  }, [userId, pret]);
  async function renommer(nom: string): Promise<string | null> {
    if (!supabase || !userId) return "Connecte-toi pour choisir ton nom visible.";
    const n = nom.trim().slice(0, 40);
    const { data, error } = await supabase.from("profiles").update({ display_name: n }).eq("user_id", userId).select("user_id");
    if (error || !data?.length) return "Enregistrement impossible : réessaie plus tard."; // 0 ligne : rien n'a été écrit
    setP((x) => ({ ...x, displayName: n }));
    return null;
  }
  return { ...p, renommer };
}
