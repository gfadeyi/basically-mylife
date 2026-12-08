import type { CSSProperties } from "react";
import { patch } from "../../core/db";
import { todayKey } from "../../core/platform";
import { T, fmtJour, useEcheances, useExamens, useRappels } from "./data";
import { REVISION_COLOR, TYPES, addDays, type Echeance, type Examen } from "./revisions";

const tint = (color: string) => ({ "--tint": color } as CSSProperties);

/** Tuile du hub : devoirs, partiels et rendus des 7 prochains jours (et en retard), examens proches, révision du jour. */
export function EcheancesTile() {
  useRappels();
  const today = todayKey();
  const fin = addDays(today, 7);
  const echeances = (useEcheances() ?? []).filter((e) => !e.done && e.date <= fin);
  const examens = useExamens() ?? [];
  const proches = examens.filter((x) => x.date >= today && x.date <= fin);
  const revisions = examens.flatMap((x) => x.slots.map((s, i) => ({ x, s, i }))).filter(({ s }) => s.date === today && !s.done);

  if (echeances.length + proches.length + revisions.length === 0)
    return <div className="flex h-full"><p className="m-auto text-sm text-muted">Rien à rendre dans les 7 jours.</p></div>;

  return (
    <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto">
      {revisions.map(({ x, s, i }) => (
        <li key={`${x.id}-${i}`}>
          <label className="flex items-center gap-3 rounded-lg px-1.5 py-1.5 hover:bg-panel-2">
            <input type="checkbox" className="h-4 w-4 accent-[var(--accent)]"
              onChange={() => patch<Examen>(T.examens, x.id, { slots: x.slots.map((c, k) => (k === i ? { ...c, done: true } : c)) })} />
            <span className="min-w-0 flex-1 truncate text-sm">Réviser {x.subject} : {s.chapters.join(", ")}</span>
            <span style={tint(REVISION_COLOR)} className="badge">Aujourd'hui</span>
          </label>
        </li>
      ))}
      {proches.map((x) => (
        <li key={x.id} className="flex items-center gap-3 px-1.5 py-1.5">
          <span className="h-4 w-4 shrink-0" />
          <span className="min-w-0 flex-1 truncate text-sm font-medium">Examen · {x.subject}</span>
          <span style={tint("var(--color-coral)")} className="badge first-letter:uppercase">{x.date === today ? "Aujourd'hui" : fmtJour(x.date)}</span>
        </li>
      ))}
      {echeances.map((e) => (
        <li key={e.id}>
          <label className="flex items-center gap-3 rounded-lg px-1.5 py-1.5 hover:bg-panel-2">
            <input type="checkbox" className="h-4 w-4 accent-[var(--accent)]" onChange={() => patch<Echeance>(T.echeances, e.id, { done: 1 })} />
            <span className="min-w-0 flex-1 truncate text-sm">{e.subject} · {e.title}</span>
            <span style={tint(e.date < today ? "var(--color-coral)" : TYPES.find((t) => t.id === e.type)!.color)} className="badge first-letter:uppercase">
              {e.date < today ? "En retard" : e.date === today ? "Aujourd'hui" : fmtJour(e.date)}
            </span>
          </label>
        </li>
      ))}
    </ul>
  );
}
