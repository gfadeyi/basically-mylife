import { useEffect, useState } from "react";
import { supabase } from "./supabase";
import type { Role } from "./modulesActifs";
export { modulesActifs, OBLIGATOIRES_PROPRIO, type Role } from "./modulesActifs";

// Rôle gardé sur l'appareil : connu hors ligne et dès l'ouverture (vidé au changement de compte avec le reste).
const ROLE = "bml:role";
export const roleEnCache = (): Role | null => { try { const r = localStorage.getItem(ROLE); return r === "owner" || r === "user" ? r : null; } catch { return null; } };

export interface Profil { role: Role | null; displayName: string }

/**
 * Profil du compte connecté (table « profiles », voir supabase/comptes.sql). Sans compte : rôle inconnu (null).
 * Si la table n'existe pas encore sur le serveur (comptes.sql pas exécuté), l'instance n'a qu'un compte : le propriétaire.
 */
export function useProfil(userId: string | undefined): Profil & { renommer: (nom: string) => Promise<string | null> } {
  const [p, setP] = useState<Profil>({ role: userId ? roleEnCache() : null, displayName: "" });
  useEffect(() => {
    if (!supabase || !userId) { setP({ role: null, displayName: "" }); return; }
    let stop = false;
    void supabase.from("profiles").select("display_name, role").eq("user_id", userId).maybeSingle().then(({ data, error }) => {
      if (stop) return;
      const absente = error && /PGRST205|42P01|does not exist|schema cache/i.test(`${error.code} ${error.message}`);
      const role: Role | null = data ? (data.role === "owner" ? "owner" : "user") : absente ? "owner" : roleEnCache();
      if (role) try { localStorage.setItem(ROLE, role); } catch { /* cache facultatif */ }
      setP({ role, displayName: data?.display_name ?? "" });
    });
    return () => { stop = true; };
  }, [userId]);
  async function renommer(nom: string): Promise<string | null> {
    if (!supabase || !userId) return "Connecte-toi pour choisir ton nom visible.";
    const n = nom.trim().slice(0, 40);
    const { error } = await supabase.from("profiles").update({ display_name: n }).eq("user_id", userId);
    if (error) return "Enregistrement impossible : réessaie plus tard.";
    setP((x) => ({ ...x, displayName: n }));
    return null;
  }
  return { ...p, renommer };
}
