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
}

/** Adaptateur Supabase : une seule table générique "records" (voir supabase/schema.sql). */
export const supabaseAdapter: SyncAdapter = {
  name: "Supabase",

  async pull(since) {
    if (!supabase) return null;
    const tables: Snapshot["tables"] = {};
    const pageSize = 1000;
    for (let from = 0; ; from += pageSize) {
      const { data, error } = await supabase
        .from("records")
        .select("table_name,id,updated_at,deleted,data")
        .gt("updated_at", since)
        .order("updated_at")
        .range(from, from + pageSize - 1);
      if (error) throw error;
      for (const r of data as RemoteRow[]) (tables[r.table_name] ??= []).push(r.data);
      if (data.length < pageSize) break;
    }
    return { app: "basically-mylife", exportedAt: Date.now(), tables };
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
