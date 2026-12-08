import { useState, type CSSProperties, type FormEvent } from "react";
import { patch, remove, save, type Rec } from "../../../core/db";
import { todayKey } from "../../../core/platform";
import { T, fmtJour, useEcheances, useExamens } from "./data";
import { REVISION_COLOR, TYPES, addDays, type Echeance, type EcheanceType, type Examen } from "./revisions";

type Vue = "semaine" | "mois";

/** Ce qui tombe un jour donné : échéances, examens, créneaux de révision. */
type Item =
  | { kind: "echeance"; e: Rec<Echeance> }
  | { kind: "examen"; x: Rec<Examen> }
  | { kind: "revision"; x: Rec<Examen>; i: number };

const typeOf = (t: EcheanceType) => TYPES.find((x) => x.id === t)!;
const tint = (color: string) => ({ "--tint": color } as CSSProperties);
const lundi = (iso: string) => addDays(iso, -((new Date(`${iso}T12:00:00`).getDay() + 6) % 7));

function itemLabel(it: Item) {
  if (it.kind === "echeance") return { text: `${it.e.subject} · ${it.e.title}`, color: typeOf(it.e.type).color, done: !!it.e.done };
  if (it.kind === "examen") return { text: `Examen · ${it.x.subject}`, color: "var(--color-coral)", done: false };
  const s = it.x.slots[it.i];
  return { text: `Réviser ${it.x.subject} : ${s.chapters.join(", ")}`, color: REVISION_COLOR, done: s.done };
}

/** Calendrier des devoirs, partiels et rendus, avec les examens et les révisions prévues. */
export function Calendrier() {
  const today = todayKey();
  const echeances = useEcheances() ?? [];
  const examens = useExamens() ?? [];
  const [vue, setVue] = useState<Vue>("semaine");
  const [jour, setJour] = useState(today);
  const [edit, setEdit] = useState<Rec<Echeance> | null>(null);

  const itemsDu = (d: string): Item[] => [
    ...examens.filter((x) => x.date === d).map((x) => ({ kind: "examen" as const, x })),
    ...echeances.filter((e) => e.date === d).map((e) => ({ kind: "echeance" as const, e })),
    ...examens.flatMap((x) => x.slots.map((s, i) => (s.date === d ? { kind: "revision" as const, x, i } : null)).filter((v) => v !== null)),
  ];

  // semaine : du lundi au dimanche ; mois : semaines complètes qui couvrent le mois
  const debut = vue === "semaine" ? lundi(jour) : lundi(`${jour.slice(0, 8)}01`);
  const finMois = addDays(`${addDays(`${jour.slice(0, 8)}28`, 4).slice(0, 8)}01`, -1);
  const nbJours = vue === "semaine" ? 7 : Math.ceil(((Date.parse(finMois) - Date.parse(debut)) / 86400000 + 1) / 7) * 7;
  const jours = Array.from({ length: nbJours }, (_, i) => addDays(debut, i));
  const decaler = (sens: 1 | -1) => {
    if (vue === "semaine") return setJour(addDays(jour, 7 * sens));
    const d = new Date(`${jour.slice(0, 8)}01T12:00:00`);
    d.setMonth(d.getMonth() + sens);
    setJour(d.toLocaleDateString("sv-SE"));
  };
  const titre = vue === "semaine"
    ? `Semaine du ${fmtJour(debut, { day: "numeric", month: "long" })}`
    : fmtJour(jour, { month: "long", year: "numeric" });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="tabs" role="group" aria-label="Affichage">
          {(["semaine", "mois"] as Vue[]).map((v) => (
            <button key={v} aria-pressed={vue === v} onClick={() => setVue(v)} className={`tab ${vue === v ? "tab-on" : ""}`}>
              {v === "semaine" ? "Semaine" : "Mois"}
            </button>
          ))}
        </span>
        <div className="flex items-center gap-1 sm:ml-auto">
          <button className="btn btn-sm" onClick={() => decaler(-1)} aria-label={vue === "semaine" ? "Semaine précédente" : "Mois précédent"}>‹</button>
          <button className="btn btn-sm" onClick={() => setJour(today)}>Aujourd'hui</button>
          <button className="btn btn-sm" onClick={() => decaler(1)} aria-label={vue === "semaine" ? "Semaine suivante" : "Mois suivant"}>›</button>
        </div>
        <p className="w-full text-sm font-medium first-letter:uppercase sm:order-first sm:w-auto sm:mr-2">{titre}</p>
      </div>

      {vue === "semaine" ? (
        <div className="grid grid-cols-1 gap-2 md:grid-cols-7">
          {jours.map((d) => (
            <button key={d} onClick={() => setJour(d)} aria-pressed={d === jour}
              className={`flex min-h-16 flex-col gap-1.5 rounded-xl border p-2 text-left transition md:min-h-40 ${d === jour ? "border-[var(--accent)]" : "border-line hover:border-muted/50"} ${d === today ? "bg-panel-2" : "bg-ink/40"}`}>
              <span className={`text-xs first-letter:uppercase ${d === today ? "font-semibold text-[var(--accent)]" : "text-muted"}`}>{fmtJour(d)}</span>
              {itemsDu(d).map((it, k) => {
                const l = itemLabel(it);
                return <span key={k} style={tint(l.color)} className={`badge max-w-full whitespace-normal text-left ${l.done ? "line-through opacity-60" : ""}`}>{l.text}</span>;
              })}
            </button>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-7 gap-1" role="grid" aria-label={titre}>
          {["L", "M", "M", "J", "V", "S", "D"].map((j, i) => <span key={i} className="pb-1 text-center text-xs text-muted">{j}</span>)}
          {jours.map((d) => {
            const items = itemsDu(d);
            const horsMois = d.slice(0, 7) !== jour.slice(0, 7);
            return (
              <button key={d} onClick={() => setJour(d)} aria-pressed={d === jour} aria-label={`${fmtJour(d, { day: "numeric", month: "long" })}, ${items.length} élément(s)`}
                className={`flex min-h-12 flex-col gap-1 rounded-lg border p-1 text-left transition md:min-h-24 md:p-1.5 ${d === jour ? "border-[var(--accent)]" : "border-line/60 hover:border-muted/50"} ${d === today ? "bg-panel-2" : "bg-ink/40"} ${horsMois ? "opacity-40" : ""}`}>
                <span className={`text-xs tabular-nums ${d === today ? "font-semibold text-[var(--accent)]" : "text-muted"}`}>{Number(d.slice(8))}</span>
                {/* téléphone : une pastille par élément ; écran large : les intitulés */}
                <span className="flex flex-wrap gap-0.5 md:hidden">
                  {items.map((it, k) => <span key={k} className="h-1.5 w-1.5 rounded-full" style={{ background: itemLabel(it).color }} />)}
                </span>
                <span className="hidden min-w-0 flex-col gap-0.5 md:flex">
                  {items.slice(0, 3).map((it, k) => {
                    const l = itemLabel(it);
                    return <span key={k} style={tint(l.color)} className={`badge block truncate ${l.done ? "line-through opacity-60" : ""}`}>{l.text}</span>;
                  })}
                  {items.length > 3 && <span className="text-xs text-muted">+{items.length - 3}</span>}
                </span>
              </button>
            );
          })}
        </div>
      )}

      <Jour jour={jour} items={itemsDu(jour)} onEdit={setEdit} />
      <EcheanceForm key={edit?.id ?? jour} jour={jour} edit={edit} onDone={() => setEdit(null)} />
    </div>
  );
}

/** Détail du jour choisi : cocher, modifier, supprimer. */
function Jour({ jour, items, onEdit }: { jour: string; items: Item[]; onEdit: (e: Rec<Echeance>) => void }) {
  return (
    <section className="panel" aria-label="Jour choisi">
      <h3 className="text-base font-semibold first-letter:uppercase">{fmtJour(jour, { weekday: "long", day: "numeric", month: "long" })}</h3>
      {items.length === 0 && <p className="text-muted">Rien ce jour-là. Ajoute un devoir, un partiel ou un rendu ci-dessous.</p>}
      <ul className="space-y-1">
        {items.map((it, k) => {
          const l = itemLabel(it);
          return (
            <li key={k} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg px-1.5 py-1.5 hover:bg-panel-2">
              {it.kind === "examen" ? <span className="h-4 w-4" /> : (
                <input type="checkbox" checked={l.done} aria-label={`Fait : ${l.text}`} className="h-4 w-4 accent-[var(--accent)]"
                  onChange={() => it.kind === "echeance"
                    ? patch<Echeance>(T.echeances, it.e.id, { done: it.e.done ? 0 : 1 })
                    : patch<Examen>(T.examens, it.x.id, { slots: it.x.slots.map((s, i) => (i === it.i ? { ...s, done: !s.done } : s)) })} />
              )}
              <span style={tint(l.color)} className="badge">{it.kind === "echeance" ? typeOf(it.e.type).label : it.kind === "examen" ? "Examen" : "Révision"}</span>
              <span className={`min-w-0 flex-1 basis-40 ${l.done ? "text-muted line-through" : ""}`}>
                {it.kind === "echeance" ? `${it.e.subject} · ${it.e.title}` : it.kind === "examen" ? it.x.subject : `${it.x.subject} : ${it.x.slots[it.i].chapters.join(", ")}`}
              </span>
              {it.kind === "echeance" && (
                <span className="ml-auto flex">
                  <button className="btn-ghost btn-sm" onClick={() => onEdit(it.e)}>Modifier</button>
                  <button className="btn-ghost btn-sm hover:text-coral" onClick={() => remove(T.echeances, it.e.id)} aria-label={`Supprimer ${l.text}`}>Supprimer</button>
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function EcheanceForm({ jour, edit, onDone }: { jour: string; edit: Rec<Echeance> | null; onDone: () => void }) {
  const [f, setF] = useState<Echeance>(edit ?? { title: "", subject: "", date: jour, type: "devoir", done: 0 });
  const set = <K extends keyof Echeance>(k: K, v: Echeance[K]) => setF((x) => ({ ...x, [k]: v }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!f.title.trim() || !f.subject.trim() || !f.date) return;
    await save<Echeance>(T.echeances, { ...f, title: f.title.trim(), subject: f.subject.trim(), id: edit?.id });
    setF({ title: "", subject: f.subject, date: f.date, type: f.type, done: 0 });
    onDone();
  }

  return (
    <form onSubmit={submit} className="grid grid-cols-2 gap-3 md:grid-cols-[1fr_1.5fr_auto_auto_auto] md:items-end" aria-label={edit ? "Modifier l'échéance" : "Ajouter une échéance"}>
      <label className="flex flex-col gap-1.5"><span className="label">Matière</span>
        <input className="input" required value={f.subject} onChange={(e) => set("subject", e.target.value)} placeholder="Réseaux" /></label>
      <label className="flex flex-col gap-1.5"><span className="label">Intitulé</span>
        <input className="input" required value={f.title} onChange={(e) => set("title", e.target.value)} placeholder="TP VLAN à rendre" /></label>
      <label className="flex flex-col gap-1.5"><span className="label">Date</span>
        <input className="input" type="date" required value={f.date} onChange={(e) => set("date", e.target.value)} /></label>
      <label className="flex flex-col gap-1.5"><span className="label">Type</span>
        <select className="input" value={f.type} onChange={(e) => set("type", e.target.value as EcheanceType)}>
          {TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
        </select></label>
      <div className="col-span-2 flex gap-2 md:col-span-1">
        <button className="btn-accent" type="submit">{edit ? "Enregistrer" : "Ajouter"}</button>
        {edit && <button className="btn-ghost" type="button" onClick={onDone}>Annuler</button>}
      </div>
    </form>
  );
}
