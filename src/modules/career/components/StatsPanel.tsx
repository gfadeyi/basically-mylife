import { useMemo } from "react";
import { todayKey } from "../../../core/platform";
import { setObjectif, useApplications, useObjectif } from "../data";
import { entonnoir, envoisParSemaine, filActivite, lundi } from "../suivi";
import { Card, fmtDate } from "./ui";

/** Onglet Statistiques : entonnoir, objectif de la semaine, envois par semaine, fil d'activité. */
export function StatsPanel() {
  const apps = useApplications();
  const goal = useObjectif();
  const today = todayKey();
  const { steps, weeks, fil, cetteSemaine, parType } = useMemo(() => {
    const weeks = envoisParSemaine(apps, today, 8);
    const sent = (k: "offre" | "spontanee") => apps.filter((a) => (a.kind ?? "offre") === k && a.appliedAt);
    const rep = (l: typeof apps) => (l.length ? Math.round((l.filter((a) => ["entretien", "offre", "refuse"].includes(a.status)).length / l.length) * 100) : null);
    return {
      steps: entonnoir(apps), weeks, fil: filActivite(apps, 30),
      cetteSemaine: apps.filter((a) => a.appliedAt && a.appliedAt >= lundi(today) && a.appliedAt <= today).length,
      parType: [{ label: "Sur offre", n: sent("offre").length, taux: rep(sent("offre")) }, { label: "Spontanées", n: sent("spontanee").length, taux: rep(sent("spontanee")) }],
    };
  }, [apps, today]);
  const max = Math.max(1, ...weeks.map((w) => w.n), goal);

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <Card title="Entonnoir">
        <ol className="flex flex-col gap-2.5">
          {steps.map((s) => (
            <li key={s.label} className="grid grid-cols-[7rem_1fr_auto] items-center gap-3 text-sm">
              <span>{s.label}</span>
              <span className="h-6 overflow-hidden rounded-md bg-line/60">
                <span className="block h-full rounded-md bg-[var(--accent)]" style={{ width: `${steps[0].n ? (s.n / steps[0].n) * 100 : 0}%`, opacity: 0.45 + 0.55 * (s.n / Math.max(1, steps[0].n)) }} />
              </span>
              <span className="w-24 text-right tabular-nums">{s.n}{s.taux != null && <span className="text-muted"> · {s.taux} %</span>}</span>
            </li>
          ))}
        </ol>
        <p className="mt-3 text-xs text-muted">Le pourcentage est le passage depuis l'étape précédente. Une candidature refusée après un entretien compte dans les entretiens.</p>
        <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
          {parType.map((t) => (
            <div key={t.label} className="rounded-lg border border-line p-3">
              <dt className="text-muted">{t.label}</dt>
              <dd><span className="text-lg font-semibold tabular-nums">{t.n}</span> envoyées{t.taux != null && <span className="text-muted"> · {t.taux} % de réponses</span>}</dd>
            </div>
          ))}
        </dl>
      </Card>

      <Card title="Objectif de la semaine">
        <div className="flex flex-wrap items-end gap-4">
          <p className="text-3xl font-semibold tabular-nums">{cetteSemaine}<span className="text-lg text-muted">{goal ? ` / ${goal}` : ""}</span></p>
          <p className="pb-1 text-sm text-muted">{goal ? (cetteSemaine >= goal ? "Objectif atteint." : `Encore ${goal - cetteSemaine} à envoyer d'ici dimanche.`) : "candidatures envoyées depuis lundi"}</p>
          <label className="ml-auto flex items-center gap-2 text-sm">Objectif par semaine
            <input className="input w-20" type="number" min={0} max={100} value={goal || ""} placeholder="0"
              onChange={(e) => { const n = Math.max(0, Math.min(100, Math.round(Number(e.target.value) || 0))); void setObjectif(n); }} /></label>
        </div>
        {goal > 0 && (
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-line" role="progressbar" aria-label="Progression de l'objectif" aria-valuemin={0} aria-valuemax={goal} aria-valuenow={Math.min(goal, cetteSemaine)}>
            <div className="h-full rounded-full bg-[var(--accent)]" style={{ width: `${Math.min(100, (cetteSemaine / goal) * 100)}%` }} />
          </div>
        )}
        <h3 className="mt-5 text-sm font-medium">Envois des 8 dernières semaines</h3>
        <div className="mt-2 flex h-32 items-end gap-1.5" role="img" aria-label={`Envois par semaine : ${weeks.map((w) => `semaine du ${fmtDate(w.semaine)} ${w.n}`).join(", ")}`}>
          {weeks.map((w) => (
            <div key={w.semaine} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
              <span className="text-xs tabular-nums text-muted">{w.n || ""}</span>
              <div className={`w-full rounded-t ${w.semaine === lundi(today) ? "bg-[var(--accent)]" : "bg-[color-mix(in_oklab,var(--accent)_45%,transparent)]"}`} style={{ height: `${(w.n / max) * 100}%`, minHeight: w.n ? 4 : 0 }} />
            </div>
          ))}
        </div>
        <div className="mt-1 flex gap-1.5 text-[0.65rem] text-muted" aria-hidden="true">
          {weeks.map((w) => <span key={w.semaine} className="flex-1 text-center">{fmtDate(w.semaine)}</span>)}
        </div>
        {goal > 0 && <p className="mt-2 text-xs text-muted">Objectif : {goal} par semaine.</p>}
      </Card>

      <Card title="Fil d'activité" className="lg:col-span-2">
        <ol className="flex flex-col">
          {fil.map((e, i) => (
            <li key={`${e.appId}-${e.at}-${i}`} className="grid grid-cols-[5.5rem_1fr] gap-3 border-l border-line py-1.5 pl-3 text-sm">
              <span className="tabular-nums text-muted">{fmtDate(e.at)}</span>
              <span className="min-w-0"><span className="font-medium">{e.company}</span> <span className="text-muted">· {e.position}</span><br />{e.detail}</span>
            </li>
          ))}
        </ol>
        {fil.length === 0 && <p className="text-sm text-muted">Rien pour l'instant : chaque candidature, relance ou changement de statut apparaîtra ici.</p>}
      </Card>
    </div>
  );
}
