import { useEffect, useRef, useState, type FormEvent } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { alive, patch, remove, save, type Rec } from "../../core/db";
import { systemNotify, todayKey } from "../../core/platform";
import { Markdown } from "../../components/Markdown";
import { T, useSubjects } from "./data";
import { addDays } from "./revisions";
import { fmtDuree, reviser, tempsParMatiere, type CoursNote, type Fiche, type Seance } from "./etude";

const PARTS = [
  { id: "pomodoro", label: "Pomodoro" },
  { id: "fiches", label: "Fiches" },
  { id: "cours", label: "Notes de cours" },
] as const;
type Part = (typeof PARTS)[number]["id"];

/** Onglet Étude : Pomodoro par matière, fiches avec quiz, notes de cours en Markdown. */
export function EtudeTab() {
  const [part, setPart] = useState<Part>(() => PARTS.find((p) => p.id === localStorage.getItem("ecole.etude"))?.id ?? "pomodoro");
  const go = (p: Part) => { setPart(p); localStorage.setItem("ecole.etude", p); };
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Outil d'étude">
        {PARTS.map((p) => <button key={p.id} className={`chip ${part === p.id ? "chip-on" : ""}`} aria-pressed={part === p.id} onClick={() => go(p.id)}>{p.label}</button>)}
      </div>
      {part === "pomodoro" && <Pomodoro />}
      {part === "fiches" && <Fiches />}
      {part === "cours" && <NotesCours />}
    </div>
  );
}

// ---------- Pomodoro ----------

interface Minuteur { phase: "focus" | "pause"; subject: string; startedAt: number; endsAt: number; focus: number; pause: number }
const KEY = "ecole.pomodoro";
const lire = (): Minuteur | null => { try { return JSON.parse(localStorage.getItem(KEY) ?? "null"); } catch { return null; } };
const ecrire = (m: Minuteur | null) => (m ? localStorage.setItem(KEY, JSON.stringify(m)) : localStorage.removeItem(KEY));

// id fixe par session : deux onglets ouverts ou deux passages ne comptent pas deux fois la même séance
const compter = (m: Minuteur, minutes: number) =>
  minutes >= 1 ? save<Seance>(T.pomodoro, { id: `pomo-${m.startedAt}`, subject: m.subject, day: todayKey(new Date(m.startedAt)), minutes }) : Promise.resolve();

function sonner(text: string) {
  navigator.vibrate?.([250, 120, 250]);
  systemNotify("Pomodoro", text);
}

function Pomodoro() {
  const subjects = useSubjects();
  const [m, setM] = useState<Minuteur | null>(lire);
  const [now, setNow] = useState(Date.now());
  const [subject, setSubject] = useState(() => lire()?.subject ?? "");
  const [focus, setFocus] = useState(25);
  const [pause, setPause] = useState(5);
  const seances = useLiveQuery(() => alive<Seance>(T.pomodoro).toArray(), []) ?? [];

  const set = (x: Minuteur | null) => { ecrire(x); setM(x); };
  // un minuteur lancé dans une autre fenêtre (navigateur et appli installée) est repris ici
  useEffect(() => {
    const on = (e: StorageEvent) => { if (e.key === KEY) { setM(lire()); setNow(Date.now()); } };
    window.addEventListener("storage", on);
    return () => window.removeEventListener("storage", on);
  }, []);
  useEffect(() => {
    if (!m) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [m]);
  // fin de phase (aussi au retour sur la page si elle s'est terminée entre-temps)
  // shortcut: vérifié seulement quand cette page est ouverte ; une notification planifiée viendra avec les notifications PWA/.exe
  useEffect(() => {
    if (!m || now < m.endsAt) return;
    if (m.phase === "focus") {
      void compter(m, m.focus);
      const fin = m.endsAt + m.pause * 60_000;
      // retour après la pause aussi : une seule notification
      if (now >= fin) { set(null); sonner(`${m.focus} min de ${m.subject} comptées.`); }
      else { set({ ...m, phase: "pause", endsAt: fin }); sonner(`${m.focus} min de ${m.subject} : pause de ${m.pause} min.`); }
    } else {
      set(null);
      sonner("Pause terminée.");
    }
  }, [m, now]);

  function start(e: FormEvent) {
    e.preventDefault();
    const s = subject.trim();
    if (!s) return;
    if ("Notification" in window && Notification.permission === "default") void Notification.requestPermission();
    const t = Date.now();
    set({ phase: "focus", subject: s, startedAt: t, endsAt: t + focus * 60_000, focus, pause });
    setNow(t);
  }
  function stop() {
    if (m?.phase === "focus") void compter(m, Math.floor((Date.now() - m.startedAt) / 60_000));
    set(null);
  }

  const left = m ? Math.max(0, Math.ceil((m.endsAt - now) / 1000)) : focus * 60;
  const total = m ? (m.phase === "focus" ? m.focus : m.pause) * 60 : focus * 60;
  const monday = addDays(todayKey(), -((new Date().getDay() + 6) % 7));
  const semaine = tempsParMatiere(seances, monday);
  const aujourdhui = tempsParMatiere(seances, todayKey()).reduce((t, x) => t + x.minutes, 0);
  const max = Math.max(1, ...semaine.map((x) => x.minutes));

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <section className="flex flex-col items-center gap-4 rounded-xl border border-line p-5" aria-label="Minuteur">
        <div className="relative grid h-48 w-48 place-items-center">
          <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90" aria-hidden="true">
            <circle cx="50" cy="50" r="45" fill="none" stroke="var(--color-line)" strokeWidth="5" />
            <circle cx="50" cy="50" r="45" fill="none" stroke={m?.phase === "pause" ? "var(--color-lime)" : "var(--accent)"} strokeWidth="5" strokeLinecap="round"
              strokeDasharray={2 * Math.PI * 45} strokeDashoffset={2 * Math.PI * 45 * (left / total)} className="transition-[stroke-dashoffset] duration-1000 ease-linear" />
          </svg>
          <div className="text-center">
            <p className="text-4xl font-semibold tabular-nums" role="timer" aria-live="off">{String(Math.floor(left / 60)).padStart(2, "0")}:{String(left % 60).padStart(2, "0")}</p>
            <p className="text-sm text-muted">{m ? (m.phase === "focus" ? m.subject : "Pause") : "Prêt"}</p>
          </div>
        </div>
        {m ? (
          <button className="btn" onClick={stop}>{m.phase === "focus" ? "Arrêter (le temps fait est compté)" : "Passer la pause"}</button>
        ) : (
          <form onSubmit={start} className="flex w-full max-w-sm flex-col gap-3">
            <label className="flex flex-col gap-1"><span className="label">Matière</span>
              <input className="input" list="pomo-matieres" required value={subject} onChange={(e) => setSubject(e.target.value)} /></label>
            <datalist id="pomo-matieres">{subjects.map((s) => <option key={s} value={s} />)}</datalist>
            <div className="flex gap-3">
              <label className="flex flex-1 flex-col gap-1"><span className="label">Travail</span>
                <select className="input" value={focus} onChange={(e) => setFocus(+e.target.value)}>{[15, 25, 45, 50].map((n) => <option key={n} value={n}>{n} min</option>)}</select></label>
              <label className="flex flex-1 flex-col gap-1"><span className="label">Pause</span>
                <select className="input" value={pause} onChange={(e) => setPause(+e.target.value)}>{[5, 10, 15].map((n) => <option key={n} value={n}>{n} min</option>)}</select></label>
            </div>
            <button className="btn-accent">Démarrer</button>
          </form>
        )}
      </section>

      <section className="flex flex-col gap-3 rounded-xl border border-line p-5" aria-label="Temps révisé">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="font-semibold">Temps révisé cette semaine</h3>
          <span className="text-sm text-muted">Aujourd'hui : {fmtDuree(aujourdhui)}</span>
        </div>
        <ul className="flex flex-col gap-2">
          {semaine.map((x) => (
            <li key={x.subject} className="grid grid-cols-[minmax(0,8rem)_1fr_auto] items-center gap-3 text-sm">
              <span className="truncate">{x.subject}</span>
              <span className="h-2 overflow-hidden rounded-full bg-line"><span className="block h-full rounded-full bg-[var(--accent)]" style={{ width: `${(x.minutes / max) * 100}%` }} /></span>
              <span className="tabular-nums text-muted">{fmtDuree(x.minutes)}</span>
            </li>
          ))}
        </ul>
        {semaine.length === 0 && <p className="text-sm text-muted">Lance un premier Pomodoro : le temps s'ajoute ici par matière.</p>}
      </section>
    </div>
  );
}

// ---------- Fiches et quiz ----------

function Fiches() {
  const today = todayKey();
  const subjects = useSubjects();
  const fiches = useLiveQuery(() => alive<Fiche>(T.fiches).toArray(), []) ?? [];
  const [filtre, setFiltre] = useState("");
  const [f, setF] = useState({ subject: "", q: "", a: "" });
  const [quiz, setQuiz] = useState<string[] | null>(null);
  const list = fiches.filter((x) => !filtre || x.subject === filtre);
  const dues = list.filter((x) => x.due <= today);
  const matieres = [...new Set([...subjects, ...fiches.map((x) => x.subject)])].sort((a, b) => a.localeCompare(b));

  async function add(e: FormEvent) {
    e.preventDefault();
    if (!f.subject.trim() || !f.q.trim() || !f.a.trim()) return;
    setF({ ...f, q: "", a: "" }); // vidé tout de suite (saisie suivante), remis si l'écriture échoue
    try { await save<Fiche>(T.fiches, { subject: f.subject.trim(), q: f.q.trim(), a: f.a.trim(), box: 1, due: today }); } catch { setF(f); }
  }

  if (quiz) return <Quiz ids={quiz} fiches={fiches} onEnd={() => setQuiz(null)} />;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1"><span className="label">Matière</span>
          <select className="input w-auto" value={filtre} onChange={(e) => setFiltre(e.target.value)}>
            <option value="">Toutes</option>{matieres.map((s) => <option key={s}>{s}</option>)}
          </select></label>
        <button className="btn-accent" disabled={!list.length} onClick={() => setQuiz((dues.length ? dues : list).map((x) => x.id).sort(() => Math.random() - 0.5))}>
          {dues.length ? `Réviser ${dues.length} fiche${dues.length > 1 ? "s" : ""}` : "Réviser quand même"}
        </button>
        <p className="text-sm text-muted">{list.length} fiche{list.length > 1 ? "s" : ""}, {dues.length} à revoir aujourd'hui</p>
      </div>
      <form onSubmit={add} className="grid grid-cols-1 gap-2 rounded-xl border border-line p-3 md:grid-cols-[10rem_1fr_1fr_auto]" aria-label="Nouvelle fiche">
        <label className="flex flex-col gap-1"><span className="label">Matière</span><input className="input" list="fiche-matieres" required value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} /></label>
        <datalist id="fiche-matieres">{matieres.map((s) => <option key={s} value={s} />)}</datalist>
        <label className="flex flex-col gap-1"><span className="label">Question</span><textarea className="input min-h-10" rows={1} required value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} /></label>
        <label className="flex flex-col gap-1"><span className="label">Réponse</span><textarea className="input min-h-10" rows={1} required value={f.a} onChange={(e) => setF({ ...f, a: e.target.value })} /></label>
        <button className="btn self-end">+ Fiche</button>
      </form>
      <ul className="grid grid-cols-1 gap-2 md:grid-cols-2">
        {list.map((x) => (
          <li key={x.id} className="flex items-start gap-3 rounded-xl border border-line p-3 text-sm">
            <div className="min-w-0 flex-1">
              <p className="font-medium">{x.q}</p>
              <p className="text-muted">{x.a}</p>
              <p className="mt-1 text-xs text-muted">{x.subject} · boîte {x.box}/5 · {x.due <= today ? "à revoir" : `revoir le ${new Date(`${x.due}T12:00:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}`}</p>
            </div>
            <button className="btn-ghost btn-sm" onClick={() => remove(T.fiches, x.id)} aria-label={`Supprimer la fiche ${x.q}`}>×</button>
          </li>
        ))}
      </ul>
      {fiches.length === 0 && <p className="text-sm text-muted">Écris une question et sa réponse : la fiche revient au bon moment (1, 2, 4, 8 puis 16 jours) tant que tu la sais.</p>}
    </div>
  );
}

function Quiz({ ids, fiches, onEnd }: { ids: string[]; fiches: Rec<Fiche>[]; onEnd: () => void }) {
  const [i, setI] = useState(0);
  const [shown, setShown] = useState(false);
  const [score, setScore] = useState(0);
  const [done, setDone] = useState(0);
  // une fiche supprimée ailleurs pendant le quiz est sautée
  const left = ids.slice(i).filter((id) => fiches.some((x) => x.id === id));
  const card = fiches.find((x) => x.id === left[0]);
  async function answer(su: boolean) {
    if (!card) return;
    await patch<Fiche>(T.fiches, card.id, reviser(card, su, todayKey()));
    if (su) setScore(score + 1);
    setDone(done + 1);
    setShown(false);
    setI(ids.indexOf(card.id) + 1);
  }
  if (!card) {
    return (
      <section className="flex flex-col items-center gap-3 rounded-xl border border-line p-6 text-center" aria-label="Résultat du quiz">
        <p className="text-3xl font-semibold tabular-nums">{score}/{done}</p>
        <p className="text-muted">{score === done ? "Tout juste. Ces fiches reviendront plus tard." : "Les fiches ratées reviennent demain."}</p>
        <button className="btn-accent" onClick={onEnd}>Terminer</button>
      </section>
    );
  }
  return (
    <section className="mx-auto flex w-full max-w-xl flex-col gap-4 rounded-xl border border-line p-5" aria-label="Quiz">
      <div className="flex items-center justify-between text-sm text-muted">
        <span>{card.subject}</span><span className="tabular-nums">{done + 1}/{done + left.length}</span>
      </div>
      <p className="text-lg font-medium">{card.q}</p>
      {shown ? (
        <>
          <p className="rounded-lg bg-panel-2 p-3" aria-live="polite">{card.a}</p>
          <div className="flex gap-2">
            <button className="btn flex-1" onClick={() => answer(false)}>À revoir</button>
            <button className="btn-accent flex-1" onClick={() => answer(true)}>Je savais</button>
          </div>
        </>
      ) : (
        <button className="btn-accent" onClick={() => setShown(true)}>Voir la réponse</button>
      )}
      <button className="btn-ghost btn-sm self-start" onClick={onEnd}>Arrêter le quiz</button>
    </section>
  );
}

// ---------- Notes de cours ----------

function NotesCours() {
  const subjects = useSubjects();
  const notes = useLiveQuery(() => alive<CoursNote>(T.coursNotes).reverse().sortBy("updatedAt"), []) ?? [];
  const [sel, setSel] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const shown = notes.filter((n) => !q || `${n.title} ${n.subject} ${n.body}`.toLowerCase().includes(q.toLowerCase()));
  const note = notes.find((n) => n.id === sel);

  async function nouvelle() {
    const n = await save<CoursNote>(T.coursNotes, { subject: subjects[0] ?? "", title: "Nouvelle note", body: "" });
    setSel(n.id);
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[16rem_1fr]">
      <aside className="flex flex-col gap-2">
        <div className="flex gap-2">
          <input className="input min-w-0 flex-1" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher" aria-label="Rechercher dans les notes de cours" />
          <button className="btn-accent" onClick={nouvelle}>+ Note</button>
        </div>
        <ul className="flex flex-col gap-1">
          {shown.map((n) => (
            <li key={n.id}>
              <button className={`w-full rounded-lg px-3 py-2 text-left text-sm ${n.id === sel ? "bg-panel-2" : "hover:bg-panel-2/60"}`} aria-current={n.id === sel} onClick={() => setSel(n.id)}>
                <span className="block truncate font-medium">{n.title || "Sans titre"}</span>
                <span className="block truncate text-xs text-muted">{n.subject || "Sans matière"}</span>
              </button>
            </li>
          ))}
        </ul>
        {notes.length === 0 && <p className="text-sm text-muted">Prends tes notes en Markdown : titres, listes et blocs de code colorés.</p>}
      </aside>
      {note ? <Editeur key={note.id} note={note} subjects={subjects} onDelete={() => setSel(null)} /> : <p className="text-sm text-muted lg:pt-2">Choisis une note ou crée-en une.</p>}
    </div>
  );
}

function Editeur({ note, subjects, onDelete }: { note: Rec<CoursNote>; subjects: string[]; onDelete: () => void }) {
  const [body, setBody] = useState(note.body);
  const [title, setTitle] = useState(note.title);
  const [apercu, setApercu] = useState(!!note.body);
  // enregistrement automatique une seconde après la dernière frappe
  useEffect(() => {
    if (body === note.body && title === note.title) return;
    const t = setTimeout(() => void patch<CoursNote>(T.coursNotes, note.id, { body, title }), 1000);
    return () => clearTimeout(t);
  }, [body, title, note]);
  const flush = () => (body !== note.body || title !== note.title) && patch<CoursNote>(T.coursNotes, note.id, { body, title });
  // fermeture, rechargement ou changement de note avant la seconde d'attente : on enregistre quand même
  const latest = useRef({ body, title, note });
  latest.current = { body, title, note };
  useEffect(() => {
    const save = () => { const l = latest.current; if (l.body !== l.note.body || l.title !== l.note.title) void patch<CoursNote>(T.coursNotes, l.note.id, { body: l.body, title: l.title }); };
    window.addEventListener("pagehide", save);
    return () => { window.removeEventListener("pagehide", save); save(); };
  }, []);

  return (
    <section className="flex min-w-0 flex-col gap-3" aria-label="Note de cours">
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex min-w-0 basis-full flex-col gap-1 sm:basis-0 sm:flex-1"><span className="label">Titre</span>
          <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} onBlur={flush} /></label>
        <label className="flex flex-col gap-1"><span className="label">Matière</span>
          <input className="input w-40" list="cours-matieres" defaultValue={note.subject} onBlur={(e) => e.target.value !== note.subject && patch<CoursNote>(T.coursNotes, note.id, { subject: e.target.value.trim() })} /></label>
        <datalist id="cours-matieres">{subjects.map((s) => <option key={s} value={s} />)}</datalist>
        <button className="btn" aria-pressed={apercu} onClick={() => { void flush(); setApercu(!apercu); }}>{apercu ? "Modifier" : "Aperçu"}</button>
        <button className="btn-ghost hover:text-coral" onClick={() => { if (confirm("Supprimer cette note ?")) { void remove(T.coursNotes, note.id); onDelete(); } }}>Supprimer</button>
      </div>
      {apercu ? (
        <article className="min-h-64 rounded-xl border border-line p-4">{body.trim() ? <Markdown text={body} /> : <p className="text-muted">Note vide.</p>}</article>
      ) : (
        <label className="flex flex-col gap-1"><span className="sr-only">Contenu en Markdown</span>
          <textarea className="input min-h-80 font-mono text-sm leading-relaxed" value={body} onChange={(e) => setBody(e.target.value)} onBlur={flush}
            placeholder={"# Titre\n- point clé\n\n```python\nprint(\"code coloré\")\n```"} />
        </label>
      )}
    </section>
  );
}
