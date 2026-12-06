import { useCallback, useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase, supabaseAdapter } from "../core/supabase";
import { syncWith } from "../core/sync";

export type SyncState = "local" | "signed-out" | "idle" | "syncing" | "error";

/** Synchro auto : au démarrage, toutes les 60 s et quand la fenêtre reprend le focus. */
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

  const run = useCallback(async () => {
    if (!supabase || !session) return;
    setState("syncing");
    try {
      await syncWith(supabaseAdapter);
      setLastSync(new Date());
      setError(null);
      setState("idle");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setState("error");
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
    return () => {
      window.clearInterval(id);
      window.removeEventListener("focus", run);
    };
  }, [session, run]);

  return { session, state, lastSync, error, run };
}
