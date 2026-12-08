import { useCallback, useEffect, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase, supabaseAdapter } from "../core/supabase";
import { resetSyncCursors, syncWith } from "../core/sync";
import { onLocalChange } from "../core/db";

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
    // La session est gardée dans le localStorage de l'appareil et rafraîchie automatiquement.
    // Sur iPhone, l'appli installée sur l'écran d'accueil a son propre stockage, séparé de Safari :
    // il faut s'y connecter une fois, même si on l'est déjà dans Safari.
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
      if (!data.session && localStorage.getItem(LAST_EMAIL_KEY) && !localStorage.getItem(MANUAL_SIGNOUT_KEY)) setLost(true);
    });
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s);
      if (s) {
        setLost(false);
        if (s.user.email) localStorage.setItem(LAST_EMAIL_KEY, s.user.email);
        localStorage.removeItem(MANUAL_SIGNOUT_KEY);
      } else if (event === "SIGNED_OUT" && !localStorage.getItem(MANUAL_SIGNOUT_KEY)) {
        setLost(true);
      }
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const running = useRef(false);
  const again = useRef(false);
  const userId = session?.user.id;

  const run = useCallback(async () => {
    if (!supabase || !userId) return;
    if (running.current) { again.current = true; return; } // un cycle à la fois
    if (!navigator.onLine) { setState("offline"); return; }
    running.current = true;
    setState("syncing");
    try {
      do {
        again.current = false;
        await syncWith(supabaseAdapter, userId);
      } while (again.current);
      setLastSync(new Date());
      setError(null);
      setState("idle");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setState(navigator.onLine ? "error" : "offline");
    } finally {
      running.current = false;
    }
  }, [userId]);

  /** Repart de zéro : récupère tout le cloud et renvoie toutes les données de cet appareil. */
  const fullResync = useCallback(async () => {
    if (!userId) return;
    resetSyncCursors(supabaseAdapter, userId);
    await run();
  }, [userId, run]);

  const signOut = useCallback(async () => {
    localStorage.setItem(MANUAL_SIGNOUT_KEY, "1");
    await run(); // pousse les derniers changements avant de partir
    await supabase?.auth.signOut();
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
    const onVisibility = () => {
      window.clearTimeout(localTimer);
      run(); // visible : on tire les nouveautés ; caché : on pousse tout de suite
    };
    const onOffline = () => setState("offline");
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("focus", run);
    window.addEventListener("pageshow", run);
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
      window.removeEventListener("focus", run);
      window.removeEventListener("pageshow", run);
      window.removeEventListener("online", run);
      window.removeEventListener("offline", onOffline);
      supabase!.removeChannel(channel);
    };
  }, [userId, run]);

  return { session, ready, state, lastSync, error, lost, run, fullResync, signOut };
}
