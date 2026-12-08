import { setCurrent, startLog, useCurrent } from "./current";
import { useActiveProgram, useSessions } from "./data";
import { WEEKDAYS, weekdayOf } from "./model";

/** Tuile d'accueil : la séance prévue aujourd'hui dans le programme actif, à lancer en un geste. */
export function TodayTile() {
  const program = useActiveProgram();
  const sessions = useSessions(program?.id ?? undefined);
  const current = useCurrent();
  const wd = weekdayOf();
  if (program === undefined) return null;
  if (!program) {
    return (
      <div className="flex flex-1 flex-col items-start justify-center gap-3">
        <p className="text-sm text-muted">Aucun programme actif.</p>
        <a className="btn" href="#/sport/programme">Importer mon programme</a>
      </div>
    );
  }
  const todays = sessions?.filter((s) => s.weekday === wd) ?? [];
  const next = sessions?.find((s) => s.weekday > wd) ?? sessions?.[0];
  return (
    <div className="flex flex-1 flex-col gap-3">
      {current && (
        <a className="btn-accent" href="#/sport/seance">Reprendre « {current.name} »</a>
      )}
      {todays.length === 0 ? (
        <p className="text-sm text-muted">
          Repos aujourd'hui.{next && <> Prochaine : <span className="text-text">{next.name}</span> ({WEEKDAYS[next.weekday].toLowerCase()}).</>}
        </p>
      ) : (
        todays.map((s) => (
          <div key={s.id} className="flex flex-col gap-2">
            <p className="text-2xl font-semibold">{s.name}</p>
            <ul className="flex flex-col gap-0.5 text-sm text-muted">
              {s.exercises.slice(0, 6).map((e) => (
                <li key={e.id} className="flex justify-between gap-2">
                  <span className="truncate">{e.name}</span>
                  <span className="shrink-0 tabular-nums">{e.sets} × {e.reps}{e.load != null ? ` · ${e.load} kg` : ""}</span>
                </li>
              ))}
              {s.exercises.length > 6 && <li>+ {s.exercises.length - 6} autres</li>}
            </ul>
            {!current && (
              <a className="btn-accent self-start" href="#/sport/seance" onClick={() => setCurrent(startLog(s))}>Commencer</a>
            )}
          </div>
        ))
      )}
      <a className="mt-auto text-sm text-muted underline-offset-2 hover:text-text hover:underline" href="#/sport/programme">{program.name}</a>
    </div>
  );
}
