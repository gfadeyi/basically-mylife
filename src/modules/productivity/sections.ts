// Onglets du module, sans leurs composants : la palette (Ctrl+K) les lit sans charger la page.
export const SECTIONS = [
  { id: "taches", label: "Tâches" },
  { id: "notes", label: "Notes" },
  { id: "habitudes", label: "Habitudes" },
  { id: "journal", label: "Journal" },
  { id: "objectifs", label: "Objectifs de l'année" },
  { id: "budget", label: "Budget" },
  { id: "revue", label: "Revue de la semaine" },
  { id: "raccourcis", label: "Raccourcis" },
] as const;
