import Dexie, { type Table } from "dexie";
import type { ModuleDefinition } from "./module";

/**
 * Champs communs à tout enregistrement synchronisable.
 * - id : UUID généré côté client (pas d'auto-incrément => fusion sans conflit d'identifiant)
 * - updatedAt : horodatage ms, sert à la fusion "le plus récent gagne"
 * - deleted : suppression logique (1) pour propager les suppressions lors d'une synchro
 */
export interface SyncFields {
  id: string;
  updatedAt: number;
  deleted: 0 | 1;
}

export type Rec<T> = T & SyncFields;

const SYNC_INDEXES = "id, updatedAt, deleted";

/** Version du schéma : à incrémenter dès qu'un module ajoute/modifie une table. */
export const SCHEMA_VERSION = 13; // 2 : tables École ; 3 : programme sport, journal, corps, nutrition, cardio ; 4 : matières et notes ; 5 : emploi du temps, réglages école, absences, projets ; 6 : Pomodoro, fiches, notes de cours ; 7 : contacts, entreprises, écoles, modèles, objectif ; 8 : réponses STAR, parcours, portfolio, compétences ; 9 : préférences du hub ; 10 : revue de la semaine (productivité) ; 11 : habitudes, journal, objectifs de l'année ; 12 : budget ; 13 : infos (météo, transports)

export const db = new Dexie("basically-mylife");

/**
 * Construit le schéma à partir des tables déclarées par chaque module.
 * Appelé une fois dans main.tsx avant le premier rendu (évite un import circulaire db <-> modules).
 */
/** Tables du socle (hors modules) : préférences de l'utilisateur. */
const CORE_TABLES: Record<string, string> = { hub_settings: "" };

export function defineSchema(mods: ModuleDefinition[]): void {
  const stores: Record<string, string> = Object.fromEntries(Object.entries(CORE_TABLES).map(([n, x]) => [n, x ? `${SYNC_INDEXES}, ${x}` : SYNC_INDEXES]));
  for (const m of mods) {
    for (const [name, extra] of Object.entries(m.tables)) {
      if (stores[name]) throw new Error(`Table "${name}" déclarée deux fois (module ${m.id})`);
      stores[name] = extra ? `${SYNC_INDEXES}, ${extra}` : SYNC_INDEXES;
    }
  }
  db.version(SCHEMA_VERSION).stores(stores);
}

/** Abonnés prévenus à chaque écriture locale (save/patch/remove) : la synchro pousse sans attendre. */
const listeners = new Set<() => void>();
export function onLocalChange(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}
const notify = () => listeners.forEach((cb) => cb());
/** Prévient la synchro d'une écriture faite hors de save/patch/remove (restauration, fusion). */
export const notifyLocalChange = notify;

export function table<T>(name: string): Table<Rec<T>, string> {
  return db.table(name);
}

/** Crée ou met à jour un enregistrement en posant les champs de synchro. */
export async function save<T extends object>(name: string, data: T & { id?: string }): Promise<Rec<T>> {
  const rec = {
    ...data,
    id: data.id ?? crypto.randomUUID(),
    updatedAt: Date.now(),
    deleted: 0,
  } as Rec<T>;
  await table<T>(name).put(rec);
  notify();
  return rec;
}

export async function patch<T>(name: string, id: string, changes: Partial<T>): Promise<void> {
  await table<T>(name).update(id, { ...changes, updatedAt: Date.now() } as never);
  notify();
}

/** Suppression logique : l'enregistrement reste pour que la synchro propage la suppression. */
export async function remove(name: string, id: string): Promise<void> {
  const now = Date.now();
  await db.table(name).update(id, { deleted: 1, deletedAt: now, updatedAt: now }); // deletedAt : départ des 30 jours de corbeille
  notify();
}

/** Un enregistrement par son id, ou undefined s'il est supprimé (une fiche vidée de la corbeille n'a plus ses champs). */
export async function getVivant<T>(name: string, id: string): Promise<Rec<T> | undefined> {
  const r = await table<T>(name).get(id);
  return r && !r.deleted ? r : undefined;
}

/** Tous les enregistrements vivants d'une table. */
export function alive<T>(name: string) {
  return table<T>(name).where("deleted").equals(0);
}
