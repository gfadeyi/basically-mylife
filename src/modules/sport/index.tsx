import { useState, type FormEvent } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import type { ModuleDefinition } from "../../core/module";
import { alive, patch, remove, save } from "../../core/db";
import { todayKey } from "../../core/platform";
import { paresseux } from "../../core/paresseux";
import { SECTIONS } from "./sections";

// page chargée à la demande (préchargée ensuite en arrière-plan) : l'ouverture de l'appli reste légère
const SportPage = paresseux(() => import("./SportPage"));
import { TodayTile } from "./TodayTile";
import { ligneSeance, T as TS, TABLES, type Program, type Session } from "./model";

interface Workout {
  day: string; // AAAA-MM-JJ (date locale)
  label: string;
  at?: number; // ordre d'ajout dans la journée
}

const T = "sport_workouts";
const LETTERS = ["L", "M", "M", "J", "V", "S", "D"];

/** "AAAA-MM-JJ" -> Date locale (new Date("AAAA-MM-JJ") serait en UTC). */
function parseKey(key: string) {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function addDays(key: string, n: number) {
  const d = parseKey(key);
  d.setDate(d.getDate() + n);
  return todayKey(d);
}

function mondayOf(key: string) {
  const d = parseKey(key);
  return addDays(key, -((d.getDay() + 6) % 7));
}

const fmtDay = (key: string) => parseKey(key).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric" });
const fmtRange = (monday: string) =>
  `${parseKey(monday).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })} – ${parseKey(addDays(monday, 6)).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}`;

/** Libellé modifiable sur place : enregistré (et synchronisé) quand on quitte le champ ou appuie sur Entrée. */
function LabelInput(props: { w: Workout & { id: string } }) {
  const [value, setValue] = useState(props.w.label);
  const commit = () => {
    const v = value.trim() || "Séance";
    if (v !== props.w.label) void patch<Workout>(T, props.w.id, { label: v });
    setValue(v);
  };
  return (
    <input
      className="min-w-0 flex-1 rounded-md bg-transparent px-1.5 py-1 text-sm outline-none focus:bg-ink/60"
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
      aria-label="Nom de la séance"
    />
  );
}

function SportTile() {
  const today = todayKey();
  const [monday, setMonday] = useState(() => mondayOf(today));
  const [selected, setSelected] = useState(today);
  const [label, setLabel] = useState("");
  const sunday = addDays(monday, 6);

  const week = useLiveQuery(
    async () =>
      (await alive<Workout>(T).filter((w) => w.day >= monday && w.day <= sunday).toArray()).sort(
        (a, b) => a.day.localeCompare(b.day) || (a.at ?? a.updatedAt) - (b.at ?? b.updatedAt),
      ),
    [monday, sunday],
  );
  const countByDay = new Map<string, number>();
  for (const w of week ?? []) countByDay.set(w.day, (countByDay.get(w.day) ?? 0) + 1);

  const thisWeek = monday === mondayOf(today);
  const goWeek = (n: number) => {
    const m = addDays(monday, 7 * n);
    setMonday(m);
    setSelected(mondayOf(today) === m ? today : m);
  };

  async function add(e: FormEvent) {
    e.preventDefault();
    await save<Workout>(T, { day: selected, label: label.trim() || "Séance", at: Date.now() });
    setLabel("");
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-baseline gap-2">
          <span className="text-3xl font-semibold tabular-nums">{week?.length ?? 0}</span>
          <span className="text-sm text-muted">séance(s) {thisWeek ? "cette semaine" : fmtRange(monday)}</span>
        </p>
        <div className="flex items-center gap-1">
          <button className="btn-ghost btn-sm" onClick={() => goWeek(-1)} aria-label="Semaine précédente">‹</button>
          {!thisWeek && (
            <button className="btn-ghost btn-sm" onClick={() => { setMonday(mondayOf(today)); setSelected(today); }}>
              Auj.
            </button>
          )}
          <button className="btn-ghost btn-sm" onClick={() => goWeek(1)} aria-label="Semaine suivante">›</button>
        </div>
      </div>

      <div className="flex gap-1.5" role="group" aria-label="Jour où ajouter une séance">
        {LETTERS.map((l, i) => {
          const key = addDays(monday, i);
          const n = countByDay.get(key) ?? 0;
          const isSel = key === selected;
          return (
            <button
              key={key}
              onClick={() => setSelected(key)}
              aria-pressed={isSel}
              title={fmtDay(key)}
              className={`relative grid h-9 flex-1 place-items-center rounded-lg text-xs font-medium transition ${
                n ? "bg-[var(--accent)] text-ink" : "bg-panel-2 text-muted"
              } ${isSel ? "ring-2 ring-text ring-offset-2 ring-offset-panel" : ""} ${key === today ? "underline underline-offset-2" : ""}`}
            >
              {l}
              {n > 1 && <span className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-text px-1 text-[10px] text-ink">{n}</span>}
            </button>
          );
        })}
      </div>

      <ul className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto">
        {week?.map((w) => (
          <li key={w.id} className="flex items-center gap-2 rounded-lg px-1 hover:bg-panel-2">
            <button
              className={`w-14 shrink-0 text-left text-xs capitalize ${w.day === selected ? "text-text" : "text-muted"}`}
              onClick={() => setSelected(w.day)}
            >
              {fmtDay(w.day)}
            </button>
            <LabelInput key={`${w.id}:${w.label}`} w={w} />
            <button
              onClick={() => remove(T, w.id)}
              className="grid h-8 w-8 shrink-0 place-items-center rounded text-lg text-muted hover:text-coral"
              aria-label={`Retirer « ${w.label} » du ${fmtDay(w.day)}`}
              title="Retirer cette séance"
            >
              ×
            </button>
          </li>
        ))}
        {week?.length === 0 && <li className="text-sm text-muted">Aucune séance cette semaine-là.</li>}
      </ul>

      <form onSubmit={add} className="flex gap-2">
        <input
          className="input"
          placeholder={`Séance du ${fmtDay(selected)} (ex. Push)`}
          value={label}
          onChange={(e) => setLabel(e.target.value)}
        />
        <button className="btn shrink-0">+ Ajouter</button>
      </form>
    </div>
  );
}

export const sport: ModuleDefinition = {
  id: "sport",
  name: "Sport",
  accent: "var(--color-coral)",
  tables: { sport_workouts: "day", ...TABLES },
  tiles: [
    { id: "today", title: "Séance du jour", size: "tall", component: TodayTile, today: true },
    { id: "week", title: "Semaine d'entraînement", size: "tall", component: SportTile },
  ],
  page: SportPage,
  sections: SECTIONS.map(({ id, label }) => ({ id, label })),
  rappel: {
    id: "seances", titre: "Sport",
    texte: async (jour) => {
      const prog = (await alive<Program & { id: string }>(TS.programs).filter((p) => p.active === 1).toArray())[0];
      return ligneSeance(await alive<Session>(TS.sessions).toArray(), prog?.id, jour);
    },
  },
};
