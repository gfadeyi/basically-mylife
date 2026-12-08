import { useState, type CSSProperties, type FormEvent } from "react";
import { patch, remove, save } from "../../../core/db";
import { todayKey } from "../../../core/platform";
import { T, useSchools, type School, type SchoolStatus } from "../data";
import { addDays } from "../automation";
import { Card, ExtLink, fmtDate } from "./ui";

const STATUTS: { id: SchoolStatus; label: string; color: string }[] = [
  { id: "a_faire", label: "Dossier à faire", color: "var(--color-muted)" },
  { id: "envoye", label: "Dossier envoyé", color: "var(--color-sky)" },
  { id: "entretien", label: "Entretien / test", color: "var(--color-violet)" },
  { id: "admis", label: "Admis", color: "var(--color-lime)" },
  { id: "refuse", label: "Refusé", color: "var(--color-coral)" },
];
const site = (s: School) => (s.url && /^https?:\/\//i.test(s.url) ? s.url : undefined);
const jours = (from: string, to: string) => Math.round((new Date(`${to}T12:00:00`).getTime() - new Date(`${from}T12:00:00`).getTime()) / 86_400_000);

/** Onglet Écoles : candidatures en école (programme, date limite, statut). */
export function EcolesPanel() {
  const schools = useSchools();
  const today = todayKey();
  const [f, setF] = useState({ name: "", program: "", deadline: "", url: "", rhythm: "" });
  // dates limites à venir d'abord, puis sans date, puis passées
  const sorted = [...schools].sort((a, b) => {
    const k = (s: School) => (!s.deadline ? `1` : s.deadline >= today ? `0${s.deadline}` : `2${s.deadline}`);
    return k(a).localeCompare(k(b));
  });
  const proches = schools.filter((s) => s.status === "a_faire" && s.deadline && s.deadline >= today && s.deadline <= addDays(today, 14));

  async function add(e: FormEvent) {
    e.preventDefault();
    if (!f.name.trim() || !f.program.trim()) return;
    await save<School>(T.schools, { name: f.name.trim(), program: f.program.trim(), deadline: f.deadline || undefined, url: f.url.trim() || undefined, rhythm: f.rhythm.trim() || undefined, status: "a_faire" });
    setF({ name: "", program: "", deadline: "", url: "", rhythm: "" });
  }

  return (
    <Card title="Écoles et dates limites">
      {proches.length > 0 && <p className="mb-3 text-sm text-amber">Dossier à finir dans les 15 jours : {proches.map((s) => s.name).join(", ")}.</p>}
      <form onSubmit={add} className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_10rem_1fr_9rem_auto]" aria-label="Nouvelle école">
        <label className="flex flex-col gap-1"><span className="label">École</span><input className="input" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
        <label className="flex flex-col gap-1"><span className="label">Formation</span><input className="input" required value={f.program} onChange={(e) => setF({ ...f, program: e.target.value })} /></label>
        <label className="flex flex-col gap-1"><span className="label">Date limite</span><input className="input" type="date" value={f.deadline} onChange={(e) => setF({ ...f, deadline: e.target.value })} /></label>
        <label className="flex flex-col gap-1"><span className="label">Lien</span><input className="input" type="url" value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} /></label>
        <label className="flex flex-col gap-1"><span className="label">Rythme</span><input className="input" value={f.rhythm} onChange={(e) => setF({ ...f, rhythm: e.target.value })} placeholder="2 j / 3 j" /></label>
        <button className="btn-accent self-end">+ École</button>
      </form>
      <ul className="flex flex-col divide-y divide-line">
        {sorted.map((s) => {
          const j = s.deadline ? jours(today, s.deadline) : null;
          const urgent = j != null && j >= 0 && j <= 7 && s.status === "a_faire";
          return (
            <li key={s.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3 text-sm">
              <div className="min-w-0 basis-full sm:basis-0 sm:flex-1">
                <p className="font-medium">{s.name} <span className="font-normal text-muted">· {s.program}</span></p>
                <p className="text-xs text-muted">{s.rhythm}{s.rhythm && site(s) && " · "}{site(s) && <ExtLink href={site(s)}>Site de la formation</ExtLink>}</p>
              </div>
              {s.deadline && (
                <span className={`tabular-nums ${urgent ? "font-semibold text-coral" : "text-muted"}`}>
                  {j! < 0 ? `Clos le ${fmtDate(s.deadline)}` : j === 0 ? "Dernier jour" : `J-${j} · ${fmtDate(s.deadline)}`}
                </span>
              )}
              <select className="input w-auto py-1 text-sm" value={s.status} style={{ color: STATUTS.find((x) => x.id === s.status)!.color } as CSSProperties}
                onChange={(e) => patch<School>(T.schools, s.id, { status: e.target.value as SchoolStatus })} aria-label={`Statut ${s.name}`}>
                {STATUTS.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
              </select>
              <button className="btn-ghost btn-sm" onClick={() => confirm(`Supprimer ${s.name} ?`) && remove(T.schools, s.id)} aria-label={`Supprimer ${s.name}`}>×</button>
            </li>
          );
        })}
      </ul>
      {schools.length === 0 && <p className="text-sm text-muted">Ajoute les écoles visées avec leur date limite : le compte à rebours s'affiche ici.</p>}
    </Card>
  );
}
