import type { DraftProgram } from "./importer.ts";

const e = (name: string, sets: number, reps: string, rest = 90, extra: object = {}) => ({ name, sets, reps, rest, ...extra });
const W = { warmup: true };

/** Modèles de départ, sans charges : elles se règlent à la première séance. */
export const TEMPLATES: DraftProgram[] = [
  {
    name: "Full body 3 jours",
    sessions: [
      { name: "Full body A", weekday: 0, exercises: [e("Squat", 3, "6-8", 150, W), e("Développé couché", 3, "6-8", 150, W), e("Rowing barre", 3, "8-10", 120), e("Élévations latérales", 3, "12-15", 60), e("Gainage", 3, "45 s", 60)] },
      { name: "Full body B", weekday: 2, exercises: [e("Soulevé de terre", 3, "5", 180, W), e("Développé militaire", 3, "6-8", 120, W), e("Tractions", 3, "6-10", 120), e("Fentes bulgares", 3, "10", 90), e("Curl marteau", 3, "12", 60)] },
      { name: "Full body C", weekday: 4, exercises: [e("Presse à cuisses", 3, "10-12", 120), e("Développé incliné haltères", 3, "8-10", 120), e("Tirage horizontal", 3, "10-12", 90), e("Soulevé de terre roumain", 3, "8-10", 120), e("Extension triceps poulie", 3, "12", 60)] },
    ],
  },
  {
    name: "Push / Pull / Legs",
    sessions: [
      { name: "Push", weekday: 0, exercises: [e("Développé couché", 4, "6-8", 150, W), e("Développé haltères assis", 3, "8-10", 120), e("Écarté poulie", 3, "12-15", 60), e("Élévations latérales", 3, "12-15", 60, { kind: "superset", group: "A" }), e("Extension triceps poulie", 3, "10-12", 60, { kind: "superset", group: "A" })] },
      { name: "Pull", weekday: 2, exercises: [e("Tractions", 4, "6-10", 150), e("Rowing barre", 3, "8-10", 120, W), e("Face pull", 3, "15", 60), e("Curl barre", 3, "10", 60, { kind: "superset", group: "A" }), e("Curl marteau", 3, "12", 60, { kind: "superset", group: "A" })] },
      { name: "Legs", weekday: 4, exercises: [e("Squat", 4, "6-8", 180, W), e("Soulevé de terre roumain", 3, "8-10", 120), e("Presse à cuisses", 3, "12", 90), e("Leg curl", 3, "12", 60), e("Mollets debout", 4, "12-15", 60)] },
    ],
  },
  {
    name: "Upper / Lower 4 jours",
    sessions: [
      { name: "Upper force", weekday: 0, exercises: [e("Développé couché", 4, "5", 180, W), e("Rowing barre", 4, "6", 150, W), e("Développé militaire", 3, "8", 120), e("Tractions", 3, "8", 120), e("Barre au front", 3, "10", 60)] },
      { name: "Lower force", weekday: 1, exercises: [e("Squat", 4, "5", 180, W), e("Soulevé de terre roumain", 3, "8", 150), e("Fentes bulgares", 3, "10", 90), e("Mollets debout", 4, "12", 60), e("Relevés de jambes", 3, "12", 60)] },
      { name: "Upper volume", weekday: 3, exercises: [e("Développé incliné haltères", 4, "10", 120), e("Tirage vertical", 4, "10", 120), e("Élévations latérales", 3, "15", 60, { kind: "dropset" }), e("Curl haltères incliné", 3, "12", 60), e("Extension triceps poulie", 3, "12", 60)] },
      { name: "Lower volume", weekday: 4, exercises: [e("Presse à cuisses", 4, "12", 120), e("Hip thrust", 4, "10", 120, W), e("Leg extension", 3, "15", 60, { kind: "superset", group: "A" }), e("Leg curl", 3, "15", 60, { kind: "superset", group: "A" }), e("Gainage", 3, "45 s", 60)] },
    ],
  },
];
