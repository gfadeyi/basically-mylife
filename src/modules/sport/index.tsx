import { useLiveQuery } from "dexie-react-hooks";
import type { ModuleDefinition } from "../../core/module";
import { alive, save } from "../../core/db";
import { todayKey } from "../../core/platform";

interface Workout {
  day: string;
  label: string;
}

function mondayKey() {
  const d = new Date();
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return todayKey(d);
}

function SportTile() {
  const since = mondayKey();
  const week = useLiveQuery(() => alive<Workout>("sport_workouts").filter((w) => w.day >= since).toArray(), [since]);
  const days = new Set(week?.map((w) => w.day));
  const labels = ["L", "M", "M", "J", "V", "S", "D"];
  return (
    <div className="flex flex-1 flex-col justify-between gap-3">
      <p className="flex items-baseline gap-2">
        <span className="text-3xl font-semibold tabular-nums">{week?.length ?? 0}</span>
        <span className="text-sm text-muted">séance(s) cette semaine</span>
      </p>
      <div className="flex gap-1.5">
        {labels.map((l, i) => {
          const d = new Date(since);
          d.setDate(d.getDate() + i);
          const on = days.has(todayKey(d));
          return (
            <span key={i} className={`grid h-8 flex-1 place-items-center rounded-lg text-xs font-medium ${on ? "bg-[var(--accent)] text-ink" : "bg-panel-2 text-muted"}`}>
              {l}
            </span>
          );
        })}
      </div>
      <button className="btn" onClick={() => save<Workout>("sport_workouts", { day: todayKey(), label: "Séance" })}>
        + Séance faite aujourd'hui
      </button>
    </div>
  );
}

export const sport: ModuleDefinition = {
  id: "sport",
  name: "Sport",
  accent: "var(--color-coral)",
  tables: { sport_workouts: "day" },
  tiles: [{ id: "week", title: "Semaine d'entraînement", size: "s", component: SportTile }],
};
