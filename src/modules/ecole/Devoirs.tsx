import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { patch, save, type Rec } from "../../core/db";
import { attach, localFiles, openFile } from "../../core/localFiles";
import { todayKey } from "../../core/platform";
import { Calendrier } from "./Calendrier";
import { T, fmtJour, supprimerDevoir, useEcheances, useSubjects } from "./data";
import { PRIORITES, STATUTS, TYPES, joursAvant, statutOf, statutPatch, type Echeance, type EcheanceType, type Statut } from "./revisions";

type Vue = "calendrier" | "kanban" | "liste";
const VUES: { id: Vue; label: string }[] = [{ id: "calendrier", label: "Calendrier" }, { id: "kanban", label: "Kanban" }, { id: "liste", label: "Liste" }];
const PRIO_COLOR = ["var(--color-muted)", "var(--color-sky)", "var(--color-coral)"];
const tint = (c: string) => ({ "--tint": c }) as CSSProperties;
const typeOf = (t: EcheanceType) => TYPES.find((x) => x.id === t)!;

/** Onglet Devoirs : calendrier, Kanban (glisser-déposer ou menu) ou liste, et fiche détaillée de chaque devoir. */
export function Devoirs() {
  const [vue, setVue] = useState<Vue>(() => VUES.find((v) => v.id === localStorage.getItem("ecole.vue"))?.id ?? "kanban");
  const [open, setOpen] = useState<Rec<Echeance> | "new" | null>(null);
  const items = useEcheances();
  useEffect(() => localStorage.setItem("ecole.vue", vue), [vue]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="tabs" role="group" aria-label="Affichage des devoirs">
          {VUES.map((v) => (
            <button key={v.id} aria-pressed={vue === v.id} onClick={() => setVue(v.id)} className={`tab ${vue === v.id ? "tab-on" : ""}`}>{v.label}</button>
          ))}
        </span>
        <button className="btn-accent ml-auto" onClick={() => setOpen("new")}>+ Devoir</button>
      </div>
      {vue === "calendrier" && <Calendrier onOpen={setOpen} />}
      {vue === "kanban" && <Kanban items={items ?? []} onOpen={setOpen} />}
      {vue === "liste" && <Liste items={items ?? []} onOpen={setOpen} />}
      {open && <DevoirDialog edit={open === "new" ? null : open} onClose={() => setOpen(null)} />}
    </div>
  );
}

function Card({ e, onOpen, draggable }: { e: Rec<Echeance>; onOpen: (e: Rec<Echeance>) => void; draggable?: boolean }) {
  const today = todayKey();
  const j = joursAvant(e.date, today);
  const sub = e.subtasks ?? [];
  return (
    <article
      draggable={draggable}
      onDragStart={(ev) => ev.dataTransfer.setData("text/plain", e.id)}
      className="flex flex-col gap-1.5 rounded-xl border border-line bg-panel-2/60 p-3"
    >
      <button className="text-left" onClick={() => onOpen(e)} aria-label={`Ouvrir ${e.subject} · ${e.title}`}>
        <span className="flex flex-wrap items-center gap-1.5">
          <span className="badge" style={tint(typeOf(e.type).color)}>{typeOf(e.type).label}</span>
          {(e.priority ?? 1) !== 1 && <span className="badge" style={tint(PRIO_COLOR[e.priority ?? 1])}>Priorité {PRIORITES[e.priority ?? 1].toLowerCase()}</span>}
        </span>
        <span className="mt-1 block font-medium">{e.title}</span>
        <span className="block text-sm text-muted">
          {e.subject} · <span className={!e.done && j < 0 ? "text-coral" : !e.done && j <= 2 ? "text-amber" : ""}>{j === 0 ? "aujourd'hui" : j === 1 ? "demain" : j < 0 ? `en retard (${fmtJour(e.date)})` : fmtJour(e.date)}</span>
          {e.estimate ? ` · ${e.estimate >= 60 ? `${Math.floor(e.estimate / 60)} h${e.estimate % 60 ? ` ${e.estimate % 60}` : ""}` : `${e.estimate} min`}` : ""}
          {sub.length > 0 && ` · ${sub.filter((s) => s.done).length}/${sub.length} étapes`}
        </span>
      </button>
      <select
        className="mt-1 rounded-md border border-line bg-panel px-2 py-1 text-xs md:hidden"
        value={statutOf(e)}
        onChange={(ev) => patch<Echeance>(T.echeances, e.id, statutPatch(ev.target.value as Statut))}
        aria-label={`Statut de ${e.title}`}
      >
        {STATUTS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
      </select>
    </article>
  );
}

function Kanban({ items, onOpen }: { items: Rec<Echeance>[]; onOpen: (e: Rec<Echeance>) => void }) {
  const [over, setOver] = useState<Statut | null>(null);
  // la colonne « Fait » ne garde que les deux dernières semaines
  const old = (e: Rec<Echeance>) => statutOf(e) === "fait" && joursAvant(e.date, todayKey()) < -14;
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
      {STATUTS.map((s) => {
        const col = items
          .filter((e) => statutOf(e) === s.id && !old(e))
          .sort((a, b) => (s.id === "fait" ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date) || (b.priority ?? 1) - (a.priority ?? 1)));
        return (
          <section
            key={s.id}
            aria-label={`${s.label} (${col.length})`}
            onDragOver={(ev) => { ev.preventDefault(); setOver(s.id); }}
            onDragLeave={() => setOver(null)}
            onDrop={(ev) => { ev.preventDefault(); setOver(null); void patch<Echeance>(T.echeances, ev.dataTransfer.getData("text/plain"), statutPatch(s.id)); }}
            className={`flex min-h-24 flex-col gap-2 rounded-xl border p-3 transition md:min-h-40 ${over === s.id ? "border-[var(--accent)] bg-panel-2/40" : "border-line"}`}
          >
            <h3 className="flex items-center justify-between text-sm font-semibold">{s.label}<span className="text-muted tabular-nums">{col.length}</span></h3>
            {col.map((e) => <Card key={e.id} e={e} onOpen={onOpen} draggable />)}
            {col.length === 0 && <p className="text-sm text-muted">{s.id === "fait" ? "Rien de terminé ces deux dernières semaines." : "Rien ici."}</p>}
          </section>
        );
      })}
    </div>
  );
}

function Liste({ items, onOpen }: { items: Rec<Echeance>[]; onOpen: (e: Rec<Echeance>) => void }) {
  const [showDone, setShowDone] = useState(false);
  const shown = items.filter((e) => showDone || !e.done);
  return (
    <div className="flex flex-col gap-2">
      <label className="flex items-center gap-2 text-sm text-muted">
        <input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} /> Afficher les devoirs faits
      </label>
      <ul className="flex flex-col gap-1">
        {shown.map((e) => (
          <li key={e.id} className="flex items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-panel-2">
            <input type="checkbox" className="h-4 w-4 accent-[var(--accent)]" checked={!!e.done} aria-label={`Fait : ${e.title}`}
              onChange={() => patch<Echeance>(T.echeances, e.id, statutPatch(e.done ? "a_faire" : "fait"))} />
            <button className="min-w-0 flex-1 text-left" onClick={() => onOpen(e)}>
              <span className={`block truncate ${e.done ? "text-muted line-through" : ""}`}>{e.subject} · {e.title}</span>
            </button>
            <span className="shrink-0 text-sm text-muted">{fmtJour(e.date)}</span>
          </li>
        ))}
        {shown.length === 0 && <li className="text-sm text-muted">Aucun devoir en cours. Ajoute le prochain avec « + Devoir ».</li>}
      </ul>
    </div>
  );
}

const EMPTY: Echeance = { title: "", subject: "", date: todayKey(), type: "devoir", done: 0, priority: 1 };

/** Fiche complète d'un devoir : matière, priorité, description, lien, pièce jointe, temps estimé, étapes, rappel. */
export function DevoirDialog({ edit, onClose, day }: { edit: Rec<Echeance> | null; onClose: () => void; day?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [f, setF] = useState<Echeance>(edit ?? { ...EMPTY, date: day ?? todayKey() });
  const [step, setStep] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const subjects = useSubjects();
  const files = useLiveQuery(() => (edit ? localFiles.files.where("owner").equals(edit.id).toArray() : []), [edit?.id]);
  const set = <K extends keyof Echeance>(k: K, v: Echeance[K]) => setF((x) => ({ ...x, [k]: v }));
  useEffect(() => { ref.current?.showModal(); }, []);

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    if (!f.title.trim() || !f.subject.trim()) return;
    const link = f.link?.trim();
    if (link && !/^https?:\/\//i.test(link)) { setErr("Le lien doit commencer par http:// ou https://"); return; }
    const data = { ...f, title: f.title.trim(), subject: f.subject.trim(), link: link || undefined };
    if (edit) {
      // seulement les champs modifiés ici : un rappel affiché ou un statut changé ailleurs pendant ce temps est gardé
      const changes = Object.fromEntries(Object.entries(data).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(edit[k as keyof Echeance])));
      if (Object.keys(changes).length) await patch<Echeance>(T.echeances, edit.id, changes);
    } else await save<Echeance>(T.echeances, data);
    onClose();
  }

  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="dev-h" className="panel m-auto bg-panel w-[min(40rem,calc(100vw-1.5rem))] max-h-[calc(100dvh-1.5rem)] overflow-y-auto p-0 text-text backdrop:bg-black/70">
      <form onSubmit={submit} className="grid grid-cols-2 gap-3 p-5">
        <header className="col-span-2 flex items-center justify-between">
          <h2 id="dev-h" className="text-xl font-semibold">{edit ? "Devoir" : "Nouveau devoir"}</h2>
          <button type="button" className="btn-ghost" onClick={onClose} aria-label="Fermer">✕</button>
        </header>
        <label className="col-span-2 flex flex-col gap-1"><span className="label">Intitulé</span>
          <input className="input" required autoFocus value={f.title} onChange={(e) => set("title", e.target.value)} placeholder="TP VLAN à rendre" /></label>
        <label className="flex flex-col gap-1"><span className="label">Matière</span>
          <input className="input" required list="ecole-matieres" value={f.subject} onChange={(e) => set("subject", e.target.value)} /></label>
        <datalist id="ecole-matieres">{subjects.map((s) => <option key={s} value={s} />)}</datalist>
        <label className="flex flex-col gap-1"><span className="label">Pour le</span>
          <input className="input" type="date" required value={f.date} onChange={(e) => set("date", e.target.value)} /></label>
        <label className="flex flex-col gap-1"><span className="label">Type</span>
          <select className="input" value={f.type} onChange={(e) => set("type", e.target.value as EcheanceType)}>
            {TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select></label>
        <label className="flex flex-col gap-1"><span className="label">Priorité</span>
          <select className="input" value={f.priority ?? 1} onChange={(e) => set("priority", Number(e.target.value) as 0 | 1 | 2)}>
            {PRIORITES.map((p, i) => <option key={p} value={i}>{p}</option>)}
          </select></label>
        <label className="flex flex-col gap-1"><span className="label">Statut</span>
          <select className="input" value={statutOf(f)} onChange={(e) => setF({ ...f, ...statutPatch(e.target.value as Statut) })}>
            {STATUTS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select></label>
        <label className="flex flex-col gap-1"><span className="label">Temps estimé (min)</span>
          <input className="input" inputMode="numeric" value={f.estimate ?? ""} onChange={(e) => set("estimate", Number(e.target.value.replace(/\D/g, "")) || undefined)} /></label>
        <label className="col-span-2 flex flex-col gap-1"><span className="label">Description</span>
          <textarea className="input min-h-20" value={f.description ?? ""} onChange={(e) => set("description", e.target.value || undefined)} /></label>
        <label className="col-span-2 flex flex-col gap-1"><span className="label">Lien (sujet, Moodle, dépôt…)</span>
          <input className="input" type="url" value={f.link ?? ""} onChange={(e) => { setErr(null); set("link", e.target.value || undefined); }} placeholder="https://" /></label>
        {err && <p role="alert" className="col-span-2 text-sm text-coral">{err}</p>}
        <label className="col-span-2 flex flex-col gap-1"><span className="label">Rappel</span>
          <input className="input" type="datetime-local" value={f.remind ?? ""} onChange={(e) => {
            setF((x) => ({ ...x, remind: e.target.value || undefined, reminded: false }));
            if (e.target.value && "Notification" in window && Notification.permission === "default") void Notification.requestPermission();
          }} /></label>

        <fieldset className="col-span-2 flex flex-col gap-1.5">
          <legend className="label mb-1">Étapes</legend>
          {(f.subtasks ?? []).map((s, i) => (
            <div key={i} className="flex items-center gap-2">
              <input type="checkbox" className="h-4 w-4 accent-[var(--accent)]" checked={s.done} aria-label={`Étape faite : ${s.text}`}
                onChange={() => set("subtasks", f.subtasks!.map((x, k) => (k === i ? { ...x, done: !x.done } : x)))} />
              <span className={`flex-1 text-sm ${s.done ? "text-muted line-through" : ""}`}>{s.text}</span>
              <button type="button" className="btn-ghost btn-sm" onClick={() => set("subtasks", f.subtasks!.filter((_, k) => k !== i))} aria-label={`Retirer l'étape ${s.text}`}>×</button>
            </div>
          ))}
          <div className="flex gap-2">
            <input className="input" value={step} onChange={(e) => setStep(e.target.value)} placeholder="Ajouter une étape" aria-label="Nouvelle étape"
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (step.trim()) { set("subtasks", [...(f.subtasks ?? []), { text: step.trim(), done: false }]); setStep(""); } } }} />
            <button type="button" className="btn" onClick={() => { if (step.trim()) { set("subtasks", [...(f.subtasks ?? []), { text: step.trim(), done: false }]); setStep(""); } }}>+</button>
          </div>
        </fieldset>

        {edit && (
          <fieldset className="col-span-2 flex flex-col gap-1.5">
            <legend className="label mb-1">Pièces jointes (gardées sur cet appareil)</legend>
            {files?.map((x) => (
              <div key={x.id} className="flex items-center gap-2 text-sm">
                <button type="button" className="min-w-0 flex-1 truncate text-left underline-offset-2 hover:underline" onClick={() => openFile(x)}>{x.name}</button>
                <button type="button" className="btn-ghost btn-sm" onClick={() => localFiles.files.delete(x.id)} aria-label={`Supprimer ${x.name}`}>×</button>
              </div>
            ))}
            <label className="btn cursor-pointer self-start">
              + Joindre un fichier
              <input type="file" className="sr-only" onChange={async (e) => { const file = e.target.files?.[0]; if (file) { try { await attach(edit.id, file); } catch (x) { setErr((x as Error).message); } } e.target.value = ""; }} />
            </label>
          </fieldset>
        )}

        <div className="col-span-2 flex flex-wrap gap-2">
          <button className="btn-accent">Enregistrer</button>
          {f.link && /^https?:\/\//i.test(f.link) && <a className="btn" href={f.link} target="_blank" rel="noopener noreferrer">Ouvrir le lien</a>}
          {edit && (
            <button type="button" className="btn-ghost ml-auto hover:text-coral" onClick={async () => { if (confirm("Supprimer ce devoir ?")) { await supprimerDevoir(edit.id); onClose(); } }}>
              Supprimer
            </button>
          )}
        </div>
      </form>
    </dialog>
  );
}
