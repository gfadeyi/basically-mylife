// Onglets du module, sans leurs composants : la palette (Ctrl+K) les lit sans charger la page.
export const SECTIONS = [
  { id: "programme", label: "Mon programme" },
  { id: "progression", label: "Progression" },
  { id: "corps", label: "Corps" },
  { id: "nutrition", label: "Nutrition" },
  { id: "cardio", label: "Cardio" },
  { id: "outils", label: "Outils" },
  { id: "historique", label: "Historique" },
  { id: "exercices", label: "Exercices" },
] as const;
