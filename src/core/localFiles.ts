import Dexie, { type Table } from "dexie";

/**
 * Fichiers gardés uniquement sur cet appareil (pièces jointes, photos) : jamais envoyés au cloud.
 * La synchro ne voit que la base principale ; celle-ci est séparée.
 */
export interface LocalFile {
  id: string;
  owner: string; // id de l'enregistrement auquel le fichier est attaché
  name: string;
  type: string;
  blob: Blob;
  addedAt: number;
}

class LocalFilesDb extends Dexie {
  files!: Table<LocalFile, string>;
  constructor() {
    super("basically-mylife-fichiers");
    this.version(1).stores({ files: "id, owner" });
  }
}

export const localFiles = new LocalFilesDb();

export const MAX_FILE_MB = 20;

export async function attach(owner: string, file: File): Promise<void> {
  if (file.size > MAX_FILE_MB * 1024 * 1024) throw new Error(`Fichier trop lourd (${MAX_FILE_MB} Mo maximum).`);
  await localFiles.files.add({ id: crypto.randomUUID(), owner, name: file.name, type: file.type, blob: file, addedAt: Date.now() });
}

export function openFile(f: LocalFile) {
  const url = URL.createObjectURL(f.blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = f.name;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
