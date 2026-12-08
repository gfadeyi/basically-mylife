// Corbeille (30 jours) et sauvegardes automatiques locales (une par jour, 7 gardées).
import Dexie, { type Table } from "dexie";
import { useEffect } from "react";
import { db, notifyLocalChange } from "./db";
import { exportSnapshot, mergeSnapshot, type Snapshot } from "./sync";
import { aPurger, aSauvegarder, dansCorbeille, enTrop, pierreTombale } from "./corbeille";

type Rec = { id: string; updatedAt: number; deleted?: number; purged?: number; [k: string]: unknown };

/** Éléments encore dans la corbeille, toutes tables confondues, les plus récents d'abord. */
export async function elementsCorbeille(now = Date.now()) {
  const out: { table: string; rec: Rec }[] = [];
  for (const t of db.tables) {
    const rows = (await t.where("deleted").equals(1).toArray()) as Rec[];
    for (const r of rows) if (dansCorbeille(r, now)) out.push({ table: t.name, rec: r });
  }
  return out.sort((a, b) => b.rec.updatedAt - a.rec.updatedAt);
}

/** Remet un élément supprimé : il redevient vivant et la synchro le propage. */
export async function restaurer(table: string, id: string) {
  await db.table(table).update(id, { deleted: 0, updatedAt: Date.now() });
  notifyLocalChange();
}

/** Vide le contenu d'un élément supprimé (sa date ne bouge pas : rien n'est renvoyé au cloud). */
export async function purger(table: string, id: string) {
  const r = (await db.table(table).get(id)) as Rec | undefined;
  if (r?.deleted === 1) await db.table(table).put(pierreTombale(r));
}

/** Vide tout ce qui est dans la corbeille depuis plus de 30 jours. Renvoie le nombre d'éléments vidés. */
export async function purgerVieux(now = Date.now()): Promise<number> {
  let n = 0;
  for (const t of db.tables) {
    const rows = (await t.where("deleted").equals(1).toArray()) as Rec[];
    const vieux = rows.filter((r) => aPurger(r, now));
    if (vieux.length) await t.bulkPut(vieux.map(pierreTombale));
    n += vieux.length;
  }
  return n;
}

// --- sauvegardes automatiques : base séparée, jamais synchronisée ---
export interface Sauvegarde { id?: number; at: number; size: number; rows: number; json: string }
class BaseSauvegardes extends Dexie {
  snapshots!: Table<Sauvegarde, number>;
  constructor() {
    super("basically-mylife-sauvegardes");
    this.version(1).stores({ snapshots: "++id, at" });
  }
}
export const sauvegardes = new BaseSauvegardes();

/** Prend une sauvegarde maintenant (et ne garde que les 7 plus récentes). */
export async function sauvegarder(): Promise<Sauvegarde | null> {
  const snap = await exportSnapshot();
  const rows = Object.values(snap.tables).reduce((s, r) => s + r.length, 0);
  if (!rows) return null; // base vide : rien à garder
  const json = JSON.stringify(snap);
  const s: Sauvegarde = { at: snap.exportedAt, size: json.length, rows, json };
  s.id = await sauvegardes.snapshots.add(s);
  const tout = await sauvegardes.snapshots.toArray();
  await sauvegardes.snapshots.bulkDelete(enTrop(tout).map((x) => x.id!));
  return s;
}

/** Sauvegarde du jour si la dernière a plus de 24 h. */
export async function sauvegardeAuto(now = Date.now()) {
  const derniere = await sauvegardes.snapshots.orderBy("at").last();
  if (aSauvegarder(derniere?.at, now)) await sauvegarder();
}

/** Fusionne une sauvegarde dans la base : ce qui manque revient, rien de plus récent n'est écrasé. */
export async function fusionner(s: Sauvegarde) {
  const n = await mergeSnapshot(JSON.parse(s.json) as Snapshot);
  notifyLocalChange();
  return n;
}

export function telecharger(s: Sauvegarde) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([s.json], { type: "application/json" }));
  a.download = `basically-mylife-${new Date(s.at).toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** Au démarrage : corbeille de plus de 30 jours vidée, sauvegarde du jour prise. Les erreurs ne bloquent pas l'appli. */
export function useEntretienDonnees() {
  useEffect(() => {
    const t = window.setTimeout(() => {
      void purgerVieux().catch(() => {});
      void sauvegardeAuto().catch(() => {});
    }, 3000); // après l'affichage, pour ne pas ralentir l'ouverture
    return () => window.clearTimeout(t);
  }, []);
}
