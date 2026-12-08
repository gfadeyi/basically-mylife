// Onglets du module, sans leurs composants : la palette (Ctrl+K) les lit sans charger la page.
export const SECTIONS = [
  { id: "devoirs", label: "Devoirs" },
  { id: "examens", label: "Examens" },
  { id: "revisions", label: "Révisions" },
  { id: "notes", label: "Notes" },
  { id: "etude", label: "Étude" },
  { id: "edt", label: "Emploi du temps" },
  { id: "alternance", label: "Alternance" },
  { id: "absences", label: "Absences" },
  { id: "projets", label: "Projets" },
] as const;
