import { db, notifyLocalChange, SCHEMA_VERSION, type SyncFields } from "./db";

/**
 * Couche de synchronisation.
 * La base locale (IndexedDB) est la source de vérité de chaque appareil.
 * Un "adaptateur" sait pousser/tirer des enregistrements vers un stockage partagé.
 * Fusion : pour un même id, la version au updatedAt le plus récent gagne.
 *
 * Deux voies : fichier (export/import JSON, sans serveur) et adaptateur distant (Supabase, src/core/supabase.ts).
 */
export interface Snapshot {
  app: "basically-mylife";
  exportedAt: number;
  tables: Record<string, SyncFields[]>;
  /** Curseur du serveur (son horloge) à réutiliser comme `since` au prochain pull. */
  cursor?: number;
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

/**
 * Marge de recouvrement au pull : une écriture validée juste après notre lecture peut porter
 * un horodatage serveur légèrement antérieur. Relire quelques secondes est sans risque (fusion idempotente).
 */
const PULL_OVERLAP_MS = 10_000;

/**
 * Cycle complet avec un adaptateur distant : tirer, fusionner, pousser les changements locaux.
 * `scope` isole les curseurs par compte (ex. id utilisateur Supabase).
 */
const cursorKeys = (adapter: SyncAdapter, scope: string) => ({
  // curseur serveur déjà reçu, propre à la version du schéma : un appareil mis à jour retire tout une fois,
  // pour récupérer les tables qu'il ignorait avant (mergeSnapshot les avait sautées)
  pullKey: `bml:lastPull:v${SCHEMA_VERSION}:${adapter.name}:${scope}`,
  pushKey: `bml:lastPush:${adapter.name}:${scope}`, // horloge locale du dernier envoi réussi
});

/** Oublie les curseurs : la prochaine synchro retire tout le cloud et renvoie toute la base locale. */
export function resetSyncCursors(adapter: SyncAdapter, scope = "default"): void {
  const { pullKey, pushKey } = cursorKeys(adapter, scope);
  localStorage.removeItem(pullKey);
  localStorage.removeItem(pushKey);
}

async function localIsEmpty(): Promise<boolean> {
  for (const t of db.tables) if ((await t.count()) > 0) return false;
  return true;
}

/**
 * Éléments remis depuis une sauvegarde ou un fichier : ils gardent leur ancienne date, que le curseur d'envoi a déjà
 * dépassée. On marque donc « tout renvoyer » : le prochain envoi part de zéro (le serveur ignore ce qu'il a déjà, en
 * aussi récent ou plus récent). La marque n'est retirée que par un envoi réussi commencé après elle.
 * shortcut: renvoie toute la base, pas seulement les éléments remis (simple et sûr pour des données perso) ;
 * à affiner si une base dépasse quelques dizaines de milliers d'éléments (mergeSnapshot renverrait ses lignes).
 */
const RENVOYER = "bml:toutRenvoyer";
export function toutRenvoyer(): void { localStorage.setItem(RENVOYER, String(Date.now())); }

export async function syncWith(adapter: SyncAdapter, scope = "default"): Promise<number> {
  const { pullKey, pushKey } = cursorKeys(adapter, scope);
  // Le navigateur (iOS surtout) peut vider IndexedDB sans toucher au localStorage :
  // base vide mais curseurs présents => on repart de zéro pour tout récupérer.
  if (Number(localStorage.getItem(pullKey) ?? 0) > 0 && (await localIsEmpty())) resetSyncCursors(adapter, scope);
  const lastPull = Number(localStorage.getItem(pullKey) ?? 0);
  const renvoyer = localStorage.getItem(RENVOYER);
  const lastPush = renvoyer ? 0 : Number(localStorage.getItem(pushKey) ?? 0);
  const startedAt = Date.now();

  const remote = await adapter.pull(Math.max(0, lastPull - PULL_OVERLAP_MS));
  let changed = 0;
  if (remote) {
    changed = await mergeSnapshot(remote);
    const next = remote.cursor ?? Math.max(0, ...Object.values(remote.tables).flat().map((r) => r.updatedAt));
    localStorage.setItem(pullKey, String(Math.max(lastPull, next)));
  }
  const local = await exportSnapshot(lastPush);
  if (Object.values(local.tables).some((rows) => rows.length)) await adapter.push(local);
  localStorage.setItem(pushKey, String(startedAt));
  if (renvoyer && localStorage.getItem(RENVOYER) === renvoyer) localStorage.removeItem(RENVOYER); // pas de nouvelle récupération entre-temps
  return changed;
}

export async function downloadBackup(): Promise<void> {
  const snap = await exportSnapshot();
  const blob = new Blob([JSON.stringify(snap)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `basically-mylife-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000); // libéré après le début du téléchargement
}

export async function importBackup(file: File): Promise<number> {
  const n = await mergeSnapshot(JSON.parse(await file.text()) as Snapshot);
  if (n) { toutRenvoyer(); notifyLocalChange(); } // la synchro part tout de suite
  return n;
}
