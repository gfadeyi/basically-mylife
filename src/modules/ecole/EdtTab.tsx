import { useState, type CSSProperties, type FormEvent } from "react";
import { alive, db, remove, save, type Rec } from "../../core/db";
import { todayKey } from "../../core/platform";
import { T, fmtJour, saveRythme, useCours, useRythme, RYTHME_DEFAUT } from "./data";
import { LIEU_LABEL, lieuDu, parseIcs, type Cours, type Lieu, type Rythme } from "./edt";
import { addDays } from "./revisions";

export const LIEU_COLOR: Record<Lieu, string> = { ecole: "var(--color-sky)", entreprise: "var(--color-amber)", libre: "var(--color-muted)" };
const tint = (c: string) => ({ "--tint": c }) as CSSProperties;
const lundi = (iso: string) => addDays(iso, -((new Date(`${iso}T12:00:00`).getDay() + 6) % 7));
const hm = (stamp: string) => stamp.slice(11, 16);

/** Onglet Emploi du temps : semaine de cours (import .ics ou saisie) avec le lieu du jour selon l'alternance. */
export function EdtTab() {
  const today = todayKey();
  const [monday, setMonday] = useState(lundi(today));
  const cours = useCours(monday, addDays(monday, 6)) ?? [];
  const rythme = useRythme();
  const [msg, setMsg] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const shown = days.filter((d, i) => i < 5 || cours.some((c) => c.start.startsWith(d)));

  async function importIcs(file: File) {
    let list: Cours[];
    try {
      list = parseIcs(await file.text(), addDays(today, 200)).filter((x) => x.start.slice(0, 10) >= today);
    } catch {
      setMsg("Fichier illisible : exporte ton emploi du temps au format .ics (iCalendar).");
      return;
    }
    if (!list.length) { setMsg("Aucun cours à venir dans ce fichier : rien n'a été changé."); return; }
    // réimport : seuls les cours à venir de ce même fichier (mêmes UID) sont remplacés ; les autres imports et les cours manuels restent
    const uids = new Set(list.map((c) => c.uid ?? `${c.title}|${c.start}`));
    try {
      await db.transaction("rw", T.cours, async () => {
        const old = await alive<Cours>(T.cours).filter((c) => c.source === "ics" && c.start >= today && uids.has(c.uid ?? `${c.title}|${c.start}`)).toArray();
        for (const c of old) await remove(T.cours, c.id);
        for (const c of list) await save<Cours>(T.cours, c);
      });
      setMsg(`${list.length} cours importés.`);
    } catch {
      setMsg("L'import n'a pas pu être enregistré sur cet appareil ; rien n'a été changé. Réessaie.");
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <p className="mr-auto text-sm font-medium">Semaine du {fmtJour(monday, { day: "numeric", month: "long" })}</p>
        <button className="btn btn-sm" onClick={() => setMonday(addDays(monday, -7))} aria-label="Semaine précédente">‹</button>
        <button className="btn btn-sm" onClick={() => setMonday(lundi(today))}>Cette semaine</button>
        <button className="btn btn-sm" onClick={() => setMonday(addDays(monday, 7))} aria-label="Semaine suivante">›</button>
        <label className="btn btn-sm cursor-pointer">
          Importer un .ics
          <input type="file" accept=".ics,text/calendar" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) void importIcs(f); e.target.value = ""; }} />
        </label>
        <button className="btn-accent btn-sm" onClick={() => setAdding(!adding)}>+ Cours</button>
      </div>
      {msg && <p role="status" className="text-sm text-muted">{msg}</p>}
      {adding && <CoursForm day={today} onDone={() => setAdding(false)} />}

      <div className={`grid grid-cols-1 gap-2 ${["md:grid-cols-5", "md:grid-cols-6", "md:grid-cols-7"][shown.length - 5]}`}>
        {shown.map((d) => {
          const lieu = rythme ? lieuDu(rythme, d) : null;
          const list = cours.filter((c) => c.start.startsWith(d));
          return (
            <section key={d} aria-label={fmtJour(d, { weekday: "long", day: "numeric", month: "long" })}
              className={`flex min-h-24 flex-col gap-1.5 rounded-xl border p-2 ${d === today ? "border-[var(--accent)]" : "border-line"}`}>
              <h3 className="flex items-center justify-between gap-1 text-xs">
                <span className={`first-letter:uppercase ${d === today ? "font-semibold text-[var(--accent)]" : "text-muted"}`}>{fmtJour(d)}</span>
                {lieu && <span className="badge" style={tint(LIEU_COLOR[lieu])}>{LIEU_LABEL[lieu]}</span>}
              </h3>
              {list.map((c) => <CoursItem key={c.id} c={c} />)}
              {list.length === 0 && <p className="text-xs text-muted">{lieu === "entreprise" ? "En entreprise" : "Pas de cours"}</p>}
            </section>
          );
        })}
      </div>
    </div>
  );
}

function CoursItem({ c }: { c: Rec<Cours> }) {
  return (
    <div className="group flex items-start gap-2 rounded-lg bg-panel-2/70 px-2 py-1.5 text-sm">
      <span className="min-w-0 flex-1">
        <span className="block">{c.title}</span>
        <span className="block text-xs tabular-nums text-muted">{hm(c.start)}–{hm(c.end)}{c.location ? ` · ${c.location}` : ""}</span>
      </span>
      <button className="btn-ghost btn-sm opacity-60 hover:text-coral group-hover:opacity-100" onClick={() => remove(T.cours, c.id)} aria-label={`Supprimer ${c.title} du ${c.start.slice(0, 10)}`}>×</button>
    </div>
  );
}

function CoursForm({ day, onDone }: { day: string; onDone: () => void }) {
  const [f, setF] = useState({ title: "", date: day, start: "08:30", end: "10:30", location: "", until: "" });
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!f.title.trim() || f.end <= f.start) return;
    // « chaque semaine jusqu'au » : une ligne par semaine (même table que l'import, donc même affichage et même synchro)
    for (let d = f.date; d <= (f.until || f.date); d = addDays(d, 7)) {
      await save<Cours>(T.cours, { title: f.title.trim(), start: `${d}T${f.start}`, end: `${d}T${f.end}`, location: f.location.trim() || undefined, source: "manuel" });
    }
    onDone();
  }
  return (
    <form onSubmit={submit} className="grid grid-cols-2 gap-2 rounded-xl border border-line p-3 md:grid-cols-6" aria-label="Ajouter un cours">
      <label className="col-span-2 flex flex-col gap-1"><span className="label">Cours</span><input className="input" required value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></label>
      <label className="flex flex-col gap-1"><span className="label">Jour</span><input className="input" type="date" required value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></label>
      <label className="flex flex-col gap-1"><span className="label">Début</span><input className="input" type="time" required value={f.start} onChange={(e) => setF({ ...f, start: e.target.value })} /></label>
      <label className="flex flex-col gap-1"><span className="label">Fin</span><input className="input" type="time" required value={f.end} onChange={(e) => setF({ ...f, end: e.target.value })} /></label>
      <label className="flex flex-col gap-1"><span className="label">Salle</span><input className="input" value={f.location} onChange={(e) => setF({ ...f, location: e.target.value })} /></label>
      <label className="col-span-2 flex flex-col gap-1"><span className="label">Chaque semaine jusqu'au (facultatif)</span>
        <input className="input" type="date" min={f.date} max={addDays(f.date, 366)} value={f.until} onChange={(e) => setF({ ...f, until: e.target.value })} /></label>
      <div className="col-span-2 flex items-end gap-2 md:col-span-4">
        <button className="btn-accent">Ajouter</button>
        <button type="button" className="btn-ghost" onClick={onDone}>Annuler</button>
      </div>
    </form>
  );
}

const LIEUX: Lieu[] = ["ecole", "entreprise", "libre"];
const JOURS = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];

/** Onglet Alternance : motif de la semaine, périodes particulières et calendrier du mois. */
export function AlternanceTab() {
  const saved = useRythme();
  const r: Rythme = saved ?? RYTHME_DEFAUT;
  const today = todayKey();
  const [month, setMonth] = useState(today.slice(0, 7));
  const [p, setP] = useState({ from: today, to: today, lieu: "entreprise" as Lieu });
  const first = `${month}-01`;
  const start = lundi(first);
  const days = Array.from({ length: 42 }, (_, i) => addDays(start, i)).filter((d, i) => i < 35 || d.slice(0, 7) === month);
  const shift = (n: number) => { const d = new Date(`${first}T12:00:00`); d.setMonth(d.getMonth() + n); setMonth(d.toLocaleDateString("sv-SE").slice(0, 7)); };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <section className="flex flex-col gap-3 rounded-xl border border-line p-4">
        <h3 className="font-semibold">Ma semaine type</h3>
        {!saved && <p className="text-sm text-muted">Règle ton rythme : il s'affichera en haut de l'appli et dans l'emploi du temps.</p>}
        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-7 sm:gap-1">
          {JOURS.map((j, i) => (
            <label key={j} className="flex items-center justify-between gap-3 text-sm sm:flex-col sm:gap-1 sm:text-xs">
              <span className="text-muted">{j}</span>
              <select className="w-40 rounded-md border border-line bg-panel px-1 py-1 text-sm sm:w-full sm:px-0.5 sm:text-xs" value={r.semaine[i]}
                onChange={(e) => { const v = e.target.value as Lieu; void saveRythme((c) => ({ ...c, semaine: c.semaine.map((x, k) => (k === i ? v : x)) })); }} aria-label={`Lieu du ${j.toLowerCase()}`}>
                {LIEUX.map((l) => <option key={l} value={l}>{LIEU_LABEL[l]}</option>)}
              </select>
            </label>
          ))}
        </div>
        {!saved && <button className="btn-accent self-start" onClick={() => saveRythme((c) => c)}>Enregistrer ce rythme</button>}

        <h3 className="mt-2 font-semibold">Périodes particulières</h3>
        <p className="text-sm text-muted">Semaines entières en entreprise, vacances… Elles remplacent la semaine type.</p>
        <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); if (p.to >= p.from) void saveRythme((c) => ({ ...c, periodes: [...c.periodes, p] })); }}>
          <label className="flex flex-col gap-1"><span className="label">Du</span><input className="input" type="date" value={p.from} onChange={(e) => setP({ ...p, from: e.target.value })} /></label>
          <label className="flex flex-col gap-1"><span className="label">Au</span><input className="input" type="date" min={p.from} value={p.to} onChange={(e) => setP({ ...p, to: e.target.value })} /></label>
          <label className="flex flex-col gap-1"><span className="label">Lieu</span>
            <select className="input" value={p.lieu} onChange={(e) => setP({ ...p, lieu: e.target.value as Lieu })}>{LIEUX.map((l) => <option key={l} value={l}>{LIEU_LABEL[l]}</option>)}</select></label>
          <button className="btn">+ Période</button>
        </form>
        <ul className="flex flex-col gap-1 text-sm">
          {r.periodes.map((x, i) => (
            <li key={i} className="flex items-center gap-2">
              <span className="badge" style={tint(LIEU_COLOR[x.lieu])}>{LIEU_LABEL[x.lieu]}</span>
              <span className="flex-1">du {fmtJour(x.from)} au {fmtJour(x.to)}</span>
              <button className="btn-ghost btn-sm" onClick={() => saveRythme((c) => ({ ...c, periodes: c.periodes.filter((y) => !(y.from === x.from && y.to === x.to && y.lieu === x.lieu)) }))} aria-label={`Supprimer la période du ${x.from}`}>×</button>
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-3 rounded-xl border border-line p-4">
        <div className="flex items-center gap-2">
          <h3 className="mr-auto font-semibold first-letter:uppercase">{fmtJour(first, { month: "long", year: "numeric" })}</h3>
          <button className="btn btn-sm" onClick={() => shift(-1)} aria-label="Mois précédent">‹</button>
          <button className="btn btn-sm" onClick={() => shift(1)} aria-label="Mois suivant">›</button>
        </div>
        <div className="grid grid-cols-7 gap-1">
          {JOURS.map((j) => <span key={j} className="text-center text-xs text-muted">{j}</span>)}
          {days.map((d) => {
            const l = lieuDu(r, d);
            return (
              d.slice(0, 7) !== month ? <span key={d} /> : (
                <span key={d} title={`${fmtJour(d)} : ${LIEU_LABEL[l]}`}
                  className={`grid h-9 place-items-center rounded-md text-xs tabular-nums ${d === today ? "ring-2 ring-text" : ""}`}
                  style={{ background: l === "libre" ? "transparent" : `color-mix(in oklab, ${LIEU_COLOR[l]} 35%, transparent)` }}>
                  {Number(d.slice(8))}
                </span>
              )
            );
          })}
        </div>
        <ul className="flex gap-3 text-xs text-muted" aria-label="Légende">
          {LIEUX.map((l) => <li key={l} className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-sm border border-line" style={{ background: l === "libre" ? "transparent" : `color-mix(in oklab, ${LIEU_COLOR[l]} 35%, transparent)` }} />{LIEU_LABEL[l]}</li>)}
        </ul>
      </section>
    </div>
  );
}
