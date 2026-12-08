import { useCallback, useEffect, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase, supabaseAdapter } from "../core/supabase";
import { resetSyncCursors, syncWith } from "../core/sync";
import { onLocalChange } from "../core/db";
import { preparerCompte } from "../core/compte";
import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { adopterSauvegardes, sauvegarder } from "../core/donnees";

export type SyncState = "local" | "signed-out" | "idle" | "syncing" | "error" | "offline";

/** Mémorisé à la connexion : pré-remplit le formulaire et signale une session perdue. */
export const LAST_EMAIL_KEY = "bml:lastEmail";
const MANUAL_SIGNOUT_KEY = "bml:manualSignOut";

/**
 * Synchro auto :
 * - au démarrage et dès la connexion ;
 * - ~1 s après chaque modification faite sur cet appareil (save/patch/remove) ;
 * - au retour sur l'appli (visibilitychange : indispensable sur téléphone, où "focus" ne se déclenche pas) ;
 * - quand l'appli passe en arrière-plan (on pousse avant que le téléphone ne la suspende) ;
 * - au retour du réseau, toutes les 30 s, et en temps réel dès qu'un autre appareil écrit (Supabase Realtime).
 */
export function useSync() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(!supabase);
  const [state, setState] = useState<SyncState>(supabase ? "signed-out" : "local");
  const [lastSync, setLastSync] = useState<Date | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Vrai si la session a disparu sans clic sur « Déconnexion » (jeton expiré ou révoqué). */
  const [lost, setLost] = useState(false);

  useEffect(() => {
    if (!supabase) return;
    let fini = false;
    // Session d'un compte : si les données de l'appareil sont à un autre compte, elles sont mises de côté et vidées,
    // puis la page repart de zéro (aucun état d'écran ne garde l'ancien compte) avant toute synchro.
    const adopter = async (s: Session | null) => {
      const r = s ? await preparerCompte(s.user.id, (c) => sauvegarder(c)) : null;
      if (r === "change") { window.location.reload(); return; }
      if (r === "premier") await adopterSauvegardes(s!.user.id).catch(() => {});
      if (!fini) setSession(s);
    };
    // La session est gardée dans le localStorage de l'appareil et rafraîchie automatiquement.
    // Sur iPhone, l'appli installée sur l'écran d'accueil a son propre stockage, séparé de Safari :
    // il faut s'y connecter une fois, même si on l'est déjà dans Safari.
    supabase.auth.getSession().then(async ({ data }) => {
      await adopter(data.session);
      setReady(true);
      if (!data.session && localStorage.getItem(LAST_EMAIL_KEY) && !localStorage.getItem(MANUAL_SIGNOUT_KEY)) setLost(true);
    });
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      void adopter(s);
      if (s) {
        setLost(false);
        if (s.user.email) localStorage.setItem(LAST_EMAIL_KEY, s.user.email);
        localStorage.removeItem(MANUAL_SIGNOUT_KEY);
      } else if (event === "SIGNED_OUT" && !localStorage.getItem(MANUAL_SIGNOUT_KEY)) {
        setLost(true);
      }
    });
    return () => { fini = true; data.subscription.unsubscribe(); };
  }, []);

  // cycle en cours : on peut l'attendre (resynchro complète, déconnexion)
  const inflight = useRef<Promise<boolean> | null>(null);
  const again = useRef(false);
  const userId = session?.user.id;

  /** Lance un cycle (un seul à la fois) ; résout à vrai si la synchro a réussi. */
  const run = useCallback((): Promise<boolean> => {
    if (!supabase || !userId) return Promise.resolve(false);
    if (inflight.current) { again.current = true; return inflight.current; }
    if (!navigator.onLine) { setState("offline"); return Promise.resolve(false); }
    setState("syncing");
    inflight.current = (async () => {
      try {
        do {
          again.current = false;
          await syncWith(supabaseAdapter, userId);
        } while (again.current);
        setLastSync(new Date());
        setError(null);
        setState("idle");
        return true;
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
        setState(navigator.onLine ? "error" : "offline");
        return false;
      } finally {
        inflight.current = null;
      }
    })();
    return inflight.current;
  }, [userId]);

  /** Repart de zéro : récupère tout le cloud et renvoie toutes les données de cet appareil. */
  const fullResync = useCallback(async (): Promise<boolean> => {
    if (!userId) return false;
    await inflight.current; // sinon le cycle en cours réécrirait les curseurs effacés
    resetSyncCursors(supabaseAdapter, userId);
    return run();
  }, [userId, run]);

  const signOut = useCallback(async () => {
    await inflight.current;
    await run(); // pousse les derniers changements avant de partir
    localStorage.setItem(MANUAL_SIGNOUT_KEY, "1");
    let res = await supabase?.auth.signOut();
    // serveur injoignable (hors ligne) : on se déconnecte quand même de cet appareil, plutôt que de rester connecté.
    // La session est retirée avant l'appel réseau, qui échoue encore : c'est l'absence de session qui fait foi.
    if (res?.error && isAuthRetryableFetchError(res.error)) {
      await supabase?.auth.signOut({ scope: "local" });
      if (!(await supabase?.auth.getSession())?.data.session) res = { error: null };
    }
    if (res?.error) {
      localStorage.removeItem(MANUAL_SIGNOUT_KEY);
      setError(res.error.message);
    }
  }, [run]);

  useEffect(() => {
    if (!userId) {
      if (supabase) setState("signed-out");
      return;
    }
    run();
    const id = window.setInterval(run, 30_000);

    let localTimer: number | undefined;
    const offLocal = onLocalChange(() => {
      window.clearTimeout(localTimer);
      localTimer = window.setTimeout(run, 800);
    });
    // retour sur l'appli : visibilitychange, focus et pageshow arrivent ensemble, on les regroupe
    const soon = () => {
      window.clearTimeout(localTimer);
      localTimer = window.setTimeout(run, 300);
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        window.clearTimeout(localTimer);
        run(); // caché : on pousse tout de suite, avant que le téléphone ne suspende l'appli
      } else soon();
    };
    const onOffline = () => setState("offline");
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("focus", soon);
    window.addEventListener("pageshow", soon);
    window.addEventListener("online", run);
    window.addEventListener("offline", onOffline);

    // Temps réel : une écriture d'un autre appareil déclenche un pull (regroupé sur 1,5 s).
    let timer: number | undefined;
    const channel = supabase!
      .channel(`records-${userId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "records", filter: `user_id=eq.${userId}` }, () => {
        window.clearTimeout(timer);
        timer = window.setTimeout(run, 1500);
      })
      .subscribe();

    return () => {
      window.clearInterval(id);
      window.clearTimeout(timer);
      window.clearTimeout(localTimer);
      offLocal();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("focus", soon);
      window.removeEventListener("pageshow", soon);
      window.removeEventListener("online", run);
      window.removeEventListener("offline", onOffline);
      supabase!.removeChannel(channel);
    };
  }, [userId, run]);

  return { session, ready, state, lastSync, error, lost, run, fullResync, signOut };
}
