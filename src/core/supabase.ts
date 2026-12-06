import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Snapshot, SyncAdapter } from "./sync";
import type { SyncFields } from "./db";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** Null si la synchro cloud n'est pas configurée (.env absent) : l'app reste 100 % locale. */
export const supabase: SupabaseClient | null = url && key ? createClient(url, key) : null;

interface RemoteRow {
  table_name: string;
  id: string;
  updated_at: number;
  deleted: number;
  data: SyncFields;
  server_ts: number;
}

/**
 * Adaptateur Supabase : une seule table générique "records" (voir supabase/schema.sql).
 * Le pull suit `server_ts` (horloge du serveur) et non l'horloge des appareils ;
 * le trigger côté base refuse qu'une version plus ancienne écrase une plus récente.
 */
export const supabaseAdapter: SyncAdapter = {
  name: "Supabase",

  async pull(since) {
    if (!supabase) return null;
    const tables: Snapshot["tables"] = {};
    let cursor = since;
    const pageSize = 1000;
    for (let from = 0; ; from += pageSize) {
      const { data, error } = await supabase
        .from("records")
        .select("table_name,id,updated_at,deleted,data,server_ts")
        .gt("server_ts", since)
        .order("server_ts")
        .order("table_name")
        .order("id")
        .range(from, from + pageSize - 1);
      if (error) throw error;
      for (const r of data as RemoteRow[]) {
        (tables[r.table_name] ??= []).push(r.data);
        cursor = Math.max(cursor, r.server_ts);
      }
      if (data.length < pageSize) break;
    }
    return { app: "basically-mylife", exportedAt: Date.now(), tables, cursor };
  },

  async push(snapshot) {
    if (!supabase) return;
    const rows = Object.entries(snapshot.tables).flatMap(([table_name, recs]) =>
      recs.map((r) => ({ table_name, id: r.id, updated_at: r.updatedAt, deleted: r.deleted, data: r })),
    );
    for (let i = 0; i < rows.length; i += 500) {
      const { error } = await supabase
        .from("records")
        .upsert(rows.slice(i, i + 500), { onConflict: "user_id,table_name,id" });
      if (error) throw error;
    }
  },
};
