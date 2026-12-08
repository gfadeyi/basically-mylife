// Modules au choix : règle pure, testée par scripts/check-hub.ts.

export type Role = "owner" | "user";
/** Modules toujours actifs pour le propriétaire de l'instance (les autres comptes choisissent librement). */
export const OBLIGATOIRES_PROPRIO = ["productivity", "ecole", "sport", "career"];

/** Modules affichés : tous, sauf ceux désactivés ; le propriétaire ne peut pas couper ses modules obligatoires. Pur. */
export function modulesActifs<M extends { id: string }>(tous: M[], off: string[] | undefined, role: Role | null): M[] {
  const coupes = new Set((off ?? []).filter((id) => !(role === "owner" && OBLIGATOIRES_PROPRIO.includes(id))));
  const r = tous.filter((m) => !coupes.has(m.id));
  return r.length ? r : tous.slice(0, 1); // jamais d'appli vide
}
