import { db, type SyncFields } from "./db";

/**
 * Couche de synchronisation.
 * La base locale (IndexedDB) est la source de vérité de chaque appareil.
 * Un "adaptateur" sait pousser/tirer des enregistrements vers un stockage partagé.
 * Fusion : pour un même id, la version au updatedAt le plus récent gagne.
 *
 * v1 : adaptateur "fichier" (export/import JSON) — marche entre le web et le .exe sans serveur.
 * Plus tard : adaptateur distant (Supabase, serveur perso…) qui implémente la même interface.
 */
export interface Snapshot {
  app: "basically-mylife";
  exportedAt: number;
  tables: Record<string, SyncFields[]>;
}

export interface SyncAdapter {
  name: string;
  pull(since: number): Promise<Snapshot | null>;
  push(snapshot: Snapshot): Promise<void>;
}

export async function exportSnapshot(since = 0): Promise<Snapshot> {
  const tables: Snapshot["tables"] = {};
  for (const t of db.tables) {
    tables[t.name] = (await t.where("updatedAt").above(since).toArray()) as SyncFields[];
  }
  return { app: "basically-mylife", exportedAt: Date.now(), tables };
}

/** Fusionne un snapshot dans la base locale. Renvoie le nombre d'enregistrements modifiés. */
export async function mergeSnapshot(snap: Snapshot): Promise<number> {
  if (snap.app !== "basically-mylife") throw new Error("Fichier non reconnu");
  let changed = 0;
  await db.transaction("rw", db.tables, async () => {
    for (const [name, rows] of Object.entries(snap.tables)) {
      const t = db.tables.find((x) => x.name === name);
      if (!t) continue; // table d'un module absent sur cet appareil
      for (const row of rows) {
        const local = (await t.get(row.id)) as SyncFields | undefined;
        if (!local || row.updatedAt > local.updatedAt) {
          await t.put(row);
          changed++;
        }
      }
    }
  });
  return changed;
}

const LAST_PULL_KEY = "bml:lastPull"; // plus grand updatedAt distant déjà reçu
const LAST_PUSH_KEY = "bml:lastPush"; // horloge locale du dernier envoi

/** Cycle complet avec un adaptateur distant : tirer, fusionner, pousser les changements locaux. */
export async function syncWith(adapter: SyncAdapter): Promise<number> {
  const lastPull = Number(localStorage.getItem(LAST_PULL_KEY) ?? 0);
  const lastPush = Number(localStorage.getItem(LAST_PUSH_KEY) ?? 0);
  const startedAt = Date.now();

  const remote = await adapter.pull(lastPull);
  let changed = 0;
  if (remote) {
    changed = await mergeSnapshot(remote);
    const maxSeen = Math.max(lastPull, ...Object.values(remote.tables).flat().map((r) => r.updatedAt));
    localStorage.setItem(LAST_PULL_KEY, String(maxSeen));
  }
  const local = await exportSnapshot(lastPush);
  if (Object.values(local.tables).some((rows) => rows.length)) await adapter.push(local);
  localStorage.setItem(LAST_PUSH_KEY, String(startedAt));
  return changed;
}

export async function downloadBackup(): Promise<void> {
  const snap = await exportSnapshot();
  const blob = new Blob([JSON.stringify(snap)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `basically-mylife-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
}

export async function importBackup(file: File): Promise<number> {
  return mergeSnapshot(JSON.parse(await file.text()) as Snapshot);
}
