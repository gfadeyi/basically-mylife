// Disposition des tuiles du hub : fonctions pures, testées par scripts/check-hub.ts.

/** Tuiles dans l'ordre choisi : celles déjà placées d'abord, puis les nouvelles dans l'ordre des modules. */
export function arrange<T extends { key: string }>(tiles: T[], p: { order: string[]; hidden: string[] }): { shown: T[]; hidden: T[] } {
  const rank = new Map(p.order.map((k, i) => [k, i]));
  const sorted = tiles.map((t, i) => ({ t, r: rank.get(t.key) ?? p.order.length + i })).sort((a, b) => a.r - b.r).map((x) => x.t);
  return { shown: sorted.filter((t) => !p.hidden.includes(t.key)), hidden: sorted.filter((t) => p.hidden.includes(t.key)) };
}

/** Déplace une tuile d'un cran parmi les tuiles visibles ; renvoie l'ordre complet à enregistrer. */
export function deplacer(keys: string[], key: string, dir: -1 | 1): string[] {
  const i = keys.indexOf(key), j = i + dir;
  if (i < 0 || j < 0 || j >= keys.length) return keys;
  const next = [...keys];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}


/** Modules dans l'ordre choisi ; ceux qui n'y sont pas (nouveaux) gardent leur ordre, après. */
export function ordonner<M extends { id: string }>(ms: M[], ordre: string[]): M[] {
  const rang = (id: string) => { const i = ordre.indexOf(id); return i < 0 ? ordre.length : i; };
  return [...ms].sort((a, b) => rang(a.id) - rang(b.id));
}

/** Heure des rappels du jour : choisie, sinon celle du résumé (réglages d'avant), sinon 8 h. */
export const heureRappel = (p: { heure?: string; resume?: string }) => p.heure || p.resume || "08:00";
