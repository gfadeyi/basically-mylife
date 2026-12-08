import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db, patch, save, table } from "../../core/db";
import { todayKey } from "../../core/platform";
import type { Revue, Todo } from "./types";
import { addDays, bilanSemaine, lundi } from "./taches";
import { LigneTache, useTodos } from "./TachesTab";

const JOURS = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];
const QUESTIONS: { k: keyof Revue; label: string }[] = [
  { k: "bien", label: "Ce qui a bien marché" },
  { k: "mieux", label: "Ce que je ferais autrement" },
  { k: "focus", label: "Ma priorité de la semaine prochaine" },
];

/** Revue de la semaine : bilan des tâches, report des restes, trois questions. */
export function RevueTab() {
  const [monday, setMonday] = useState(() => lundi(todayKey()));
  const all = useTodos();
  // la semaine est renvoyée avec la revue : un résultat encore celui de la semaine précédente n'est jamais affiché
  const res = useLiveQuery(async () => ({ monday, r: await table<Revue>("prod_revues").get(monday) }), [monday]);
  const charge = res?.monday === monday;
  const revue = charge && res.r && !res.r.deleted ? res.r : undefined;
  const b = bilanSemaine(all ?? [], monday, todayKey());
  const max = Math.max(1, ...b.parJour);
  const suivant = addDays(monday, 7);
  const fmt = (k: string) => new Date(`${k}T12:00:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "long" });

  // relit la revue enregistrée pour ne pas écraser un champ modifié ailleurs
  const ecrire = (k: keyof Revue, v: string) =>
    db.transaction("rw", "prod_revues", async () => {
      const cur = await table<Revue>("prod_revues").get(monday);
      if (cur && !cur.deleted) { if (cur[k] !== v) await patch<Revue>("prod_revues", monday, { [k]: v }); }
      else if (v.trim()) await save<Revue>("prod_revues", { id: monday, bien: "", mieux: "", focus: "", [k]: v });
    });

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-2">
        <button className="btn btn-sm" onClick={() => setMonday(addDays(monday, -7))} aria-label="Semaine précédente">←</button>
        <h3 className="font-semibold">Semaine du {fmt(monday)} au {fmt(addDays(monday, 6))}</h3>
        <button className="btn btn-sm" onClick={() => setMonday(suivant)} aria-label="Semaine suivante">→</button>
        {monday !== lundi(todayKey()) && <button className="btn-ghost btn-sm" onClick={() => setMonday(lundi(todayKey()))}>Cette semaine</button>}
      </div>

      <div className="grid gap-4 md:grid-cols-[auto_1fr]">
        <dl className="grid grid-cols-3 gap-4 md:grid-cols-1">
          <div><dt className="text-xs text-muted">Faites</dt><dd className="text-2xl font-semibold tabular-nums">{b.faites}<span className="text-muted">/{b.total}</span></dd></div>
          <div><dt className="text-xs text-muted">Taux</dt><dd className="text-2xl font-semibold tabular-nums">{b.taux} %</dd></div>
          <div><dt className="text-xs text-muted">Meilleur jour</dt><dd className="text-2xl font-semibold">{b.meilleurJour >= 0 ? JOURS[b.meilleurJour] : "—"}</dd></div>
        </dl>
        <figure className="flex flex-col gap-1" aria-label="Tâches faites par jour">
          <div className="flex h-28 items-end gap-2">
            {b.parJour.map((n, i) => (
              <div key={i} className="flex flex-1 flex-col items-center justify-end gap-1" title={`${JOURS[i]} : ${n} faite(s)`}>
                <span className="text-xs tabular-nums text-muted">{n || ""}</span>
                <div className="w-full max-w-10 rounded-t bg-[var(--accent)]" style={{ height: `${(n / max) * 80}px`, minHeight: n ? 4 : 1, opacity: n ? 1 : 0.25 }} />
              </div>
            ))}
          </div>
          <figcaption className="flex gap-2">{JOURS.map((j) => <span key={j} className="flex-1 text-center text-xs text-muted">{j}</span>)}</figcaption>
        </figure>
      </div>

      {b.restantes.length > 0 && suivant > todayKey() && (
        <section aria-label="Pas faites" className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">Pas faites ({b.restantes.length})</h3>
            <button className="btn btn-sm" onClick={() => Promise.all(b.restantes.map((t) => patch<Todo>("todos", t.id, { day: suivant })))}>Tout reporter au lundi {fmt(suivant)}</button>
          </div>
          <ul className="flex flex-col gap-0.5">{b.restantes.map((t) => <LigneTache key={t.id} t={t} />)}</ul>
        </section>
      )}

      <section aria-label="Questions de la revue" className="grid gap-3 md:grid-cols-3">
        {charge && QUESTIONS.map(({ k, label }) => (
          <label key={`${monday}-${k}`} className="label">{label}
            <textarea className="input min-h-28" defaultValue={revue?.[k] ?? ""} onBlur={(e) => ecrire(k, e.target.value)} />
          </label>
        ))}
      </section>
    </div>
  );
}
