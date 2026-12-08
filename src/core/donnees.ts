// Corbeille (30 jours) et sauvegardes automatiques locales (une par jour, 7 gardées).
import Dexie, { type Table } from "dexie";
import { useEffect } from "react";
import { db, notifyLocalChange } from "./db";
import { exportSnapshot, mergeSnapshot, toutRenvoyer, type Snapshot } from "./sync";
import { aPurger, dansCorbeille, enTrop, pierreTombale } from "./corbeille";
import { todayKey } from "./platform";
import { compteActuel } from "./compte";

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

/** Vide le contenu d'un élément supprimé ; la synchro propage la version vidée au cloud et aux autres appareils. */
export async function purger(table: string, id: string) {
  const r = (await db.table(table).get(id)) as Rec | undefined;
  if (r?.deleted !== 1) return;
  await db.table(table).put(pierreTombale(r, Date.now()));
  notifyLocalChange();
}

/** Vide tout ce qui est dans la corbeille depuis plus de 30 jours. Renvoie le nombre d'éléments vidés. */
export async function purgerVieux(now = Date.now()): Promise<number> {
  let n = 0;
  for (const t of db.tables) {
    const rows = (await t.where("deleted").equals(1).toArray()) as Rec[];
    const vieux = rows.filter((r) => aPurger(r, now));
    if (vieux.length) await t.bulkPut(vieux.map((r) => pierreTombale(r, now)));
    n += vieux.length;
  }
  if (n) notifyLocalChange();
  return n;
}

// --- sauvegardes automatiques : base séparée, jamais synchronisée ---
/**
 * Une sauvegarde par jour et par compte : la clé est le jour (suivi de « |compte » quand un compte est connu),
 * deux onglets ou deux clics le même jour ne font pas de doublon. Un compte ne voit que ses sauvegardes.
 */
export interface Sauvegarde { day: string; at: number; size: number; rows: number; json: string; compte?: string }
const cle = (compte: string) => (compte ? `${todayKey()}|${compte}` : todayKey());
/** Sauvegardes du compte connecté sur cet appareil (les plus récentes d'abord). */
export const mesSauvegardes = async () => (await sauvegardes.snapshots.orderBy("at").reverse().toArray()).filter((s) => (s.compte ?? "") === compteActuel());
class BaseSauvegardes extends Dexie {
  snapshots!: Table<Sauvegarde, string>;
  constructor() {
    super("basically-mylife-sauvegardes");
    this.version(1).stores({ snapshots: "day, at" });
  }
}
export const sauvegardes = new BaseSauvegardes();

/** Premier compte connecté sur l'appareil : les sauvegardes faites avant (sans compte) deviennent les siennes. */
export async function adopterSauvegardes(compte: string) {
  await sauvegardes.transaction("rw", sauvegardes.snapshots, async () => {
    for (const s of await sauvegardes.snapshots.toArray()) {
      if (s.compte) continue;
      await sauvegardes.snapshots.delete(s.day);
      await sauvegardes.snapshots.put({ ...s, compte, day: `${s.day}|${compte}` });
    }
  });
}

/** Prend (ou remplace) la sauvegarde du jour du compte, et ne garde que ses 7 derniers jours. */
export async function sauvegarder(compte = compteActuel()): Promise<Sauvegarde | null> {
  const snap = await exportSnapshot();
  const rows = Object.values(snap.tables).reduce((s, r) => s + r.length, 0);
  if (!rows) return null; // base vide : rien à garder
  const json = JSON.stringify(snap);
  const s: Sauvegarde = { day: cle(compte), at: snap.exportedAt, size: new Blob([json]).size, rows, json, ...(compte ? { compte } : {}) };
  await sauvegardes.snapshots.put(s);
  const tout = (await sauvegardes.snapshots.toArray()).filter((x) => (x.compte ?? "") === compte);
  await sauvegardes.snapshots.bulkDelete(enTrop(tout).map((x) => x.day));
  return s;
}

/** Sauvegarde du jour si elle n'existe pas encore. */
export async function sauvegardeAuto() {
  if (!(await sauvegardes.snapshots.get(cle(compteActuel())))) await sauvegarder();
}

/** Fusionne une sauvegarde dans la base : ce qui manque revient, rien de plus récent n'est écrasé. */
export async function fusionner(s: Sauvegarde) {
  const n = await mergeSnapshot(JSON.parse(s.json) as Snapshot);
  if (n) toutRenvoyer(); // sinon les éléments remis, avec leur ancienne date, n'iraient jamais au cloud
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

/**
 * Corbeille de plus de 30 jours vidée et sauvegarde du jour prise : peu après l'ouverture, puis toutes les heures
 * et au retour sur l'appli (une appli laissée ouverte plusieurs jours a bien sa sauvegarde quotidienne).
 * Les erreurs ne bloquent pas l'appli.
 */
export function useEntretienDonnees() {
  useEffect(() => {
    const entretien = () => {
      void purgerVieux().catch(() => {});
      void sauvegardeAuto().catch(() => {});
    };
    const t = window.setTimeout(entretien, 3000); // après l'affichage, pour ne pas ralentir l'ouverture
    const h = window.setInterval(entretien, 3_600_000);
    const vis = () => { if (document.visibilityState === "visible") entretien(); };
    document.addEventListener("visibilitychange", vis);
    return () => { window.clearTimeout(t); window.clearInterval(h); document.removeEventListener("visibilitychange", vis); };
  }, []);
}
