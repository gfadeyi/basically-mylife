// Corbeille et sauvegardes automatiques : règles pures, testées par scripts/check-hub.ts.

export const JOURS_CORBEILLE = 30;
const JOUR = 86_400_000;

interface Rec { id: string; updatedAt: number; deleted?: number; deletedAt?: number; [k: string]: unknown }

/** Date de suppression (les éléments supprimés avant l'ajout de deletedAt utilisent leur dernière modification). */
const supprimeLe = (r: Rec) => r.deletedAt ?? r.updatedAt;

/** Un élément supprimé est-il encore dans la corbeille (moins de 30 jours) ? */
export const dansCorbeille = (r: Rec, now: number) => r.deleted === 1 && !r.purged && now - supprimeLe(r) < JOURS_CORBEILLE * JOUR;

/** Éléments supprimés depuis plus de 30 jours dont le contenu est encore là. */
export const aPurger = (r: Rec, now: number) => r.deleted === 1 && !r.purged && now - supprimeLe(r) >= JOURS_CORBEILLE * JOUR;

/**
 * Version vidée d'un élément (la « pierre tombale ») : seulement id, dates et marque de suppression.
 * Sa date de modification avance : la synchro l'envoie, et le cloud comme les autres appareils effacent aussi le contenu.
 */
export const pierreTombale = (r: Rec, now: number): Rec => ({ id: r.id, updatedAt: now, deletedAt: supprimeLe(r), deleted: 1, purged: 1 });

/** Jours restants avant la suppression définitive. */
export const joursRestants = (r: Rec, now: number) => Math.max(0, Math.ceil((supprimeLe(r) + JOURS_CORBEILLE * JOUR - now) / JOUR));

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

// --- sauvegardes automatiques : une par jour (clé = le jour), les 7 derniers jours gardés ---
export const GARDER = 7;
/** Sauvegardes à supprimer pour n'en garder que les `n` plus récentes. */
export const enTrop = <T extends { at: number }>(list: T[], n = GARDER) => [...list].sort((a, b) => b.at - a.at).slice(n);
