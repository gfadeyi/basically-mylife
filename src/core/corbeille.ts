// Corbeille et sauvegardes automatiques : règles pures, testées par scripts/check-hub.ts.

export const JOURS_CORBEILLE = 30;
const JOUR = 86_400_000;

interface Rec { id: string; updatedAt: number; deleted?: number; [k: string]: unknown }

/** Un élément supprimé est-il encore dans la corbeille (moins de 30 jours) ? */
export const dansCorbeille = (r: Rec, now: number) => r.deleted === 1 && now - r.updatedAt < JOURS_CORBEILLE * JOUR && !r.purged;

/** Éléments supprimés depuis plus de 30 jours dont le contenu est encore là. */
export const aPurger = (r: Rec, now: number) => r.deleted === 1 && !r.purged && now - r.updatedAt >= JOURS_CORBEILLE * JOUR;

/**
 * Version vidée d'un élément : on garde seulement id, date et marque de suppression (la « pierre tombale »),
 * pour que la synchro continue de savoir qu'il est supprimé et ne le fasse pas revenir depuis un autre appareil.
 */
export const pierreTombale = (r: Rec): Rec => ({ id: r.id, updatedAt: r.updatedAt, deleted: 1, purged: 1 });

/** Jours restants avant la suppression définitive. */
export const joursRestants = (r: Rec, now: number) => Math.max(0, Math.ceil((r.updatedAt + JOURS_CORBEILLE * JOUR - now) / JOUR));

const CHAMPS = ["title", "titre", "name", "nom", "label", "text", "texte", "question", "company", "entreprise", "poste", "role", "subject", "matiere"];
/** Libellé lisible d'un enregistrement quelconque (premier champ texte parlant). */
export function libelle(r: Rec): string {
  for (const c of CHAMPS) {
    const v = r[c];
    if (typeof v === "string" && v.trim()) return v.trim().split("\n")[0].slice(0, 80);
  }
  if (typeof r.day === "string") return r.day;
  if (typeof r.date === "string") return r.date;
  return "Sans titre";
}

// --- sauvegardes automatiques ---
export const GARDER = 7;
/** Faut-il une nouvelle sauvegarde ? (une par jour au plus) */
export const aSauvegarder = (derniere: number | undefined, now: number) => !derniere || now - derniere >= JOUR;
/** Sauvegardes à supprimer pour n'en garder que les `n` plus récentes. */
export const enTrop = <T extends { at: number }>(list: T[], n = GARDER) => [...list].sort((a, b) => b.at - a.at).slice(n);
