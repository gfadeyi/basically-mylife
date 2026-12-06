import { useCallback, useEffect, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase, supabaseAdapter } from "../core/supabase";
import { syncWith } from "../core/sync";

export type SyncState = "local" | "signed-out" | "idle" | "syncing" | "error";

/**
 * Synchro auto : au démarrage, toutes les 60 s, au retour sur la fenêtre, au retour du réseau
 * et en temps réel dès qu'un autre appareil écrit (Supabase Realtime, voir supabase/schema.sql).
 */
export function useSync() {
  const [session, setSession] = useState<Session | null>(null);
  const [state, setState] = useState<SyncState>(supabase ? "signed-out" : "local");
  const [lastSync, setLastSync] = useState<Date | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  const running = useRef(false);
  const again = useRef(false);

  const run = useCallback(async () => {
    if (!supabase || !session) return;
    if (running.current) { again.current = true; return; } // un cycle à la fois
    running.current = true;
    setState("syncing");
    try {
      do {
        again.current = false;
        await syncWith(supabaseAdapter, session.user.id);
      } while (again.current);
      setLastSync(new Date());
      setError(null);
      setState("idle");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setState("error");
    } finally {
      running.current = false;
    }
  }, [session]);

  useEffect(() => {
    if (!session) {
      if (supabase) setState("signed-out");
      return;
    }
    run();
    const id = window.setInterval(run, 60_000);
    window.addEventListener("focus", run);
    window.addEventListener("online", run);

    // Temps réel : une écriture d'un autre appareil déclenche un pull (regroupé sur 1,5 s).
    let timer: number | undefined;
    const channel = supabase!
      .channel(`records-${session.user.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "records", filter: `user_id=eq.${session.user.id}` }, () => {
        window.clearTimeout(timer);
        timer = window.setTimeout(run, 1500);
      })
      .subscribe();

    return () => {
      window.clearInterval(id);
      window.clearTimeout(timer);
      window.removeEventListener("focus", run);
      window.removeEventListener("online", run);
      supabase!.removeChannel(channel);
    };
  }, [session, run]);

  return { session, state, lastSync, error, run };
}
