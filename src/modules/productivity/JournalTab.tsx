import { useEffect, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { alive, save } from "../../core/db";
import { todayKey } from "../../core/platform";
import { addDays } from "./taches";
import { HUMEURS } from "./vie";

/**
 * Humeur et texte sont deux lignes distinctes (id `<jour>:humeur` et `<jour>:texte`) : la synchro garde la plus
 * récente de chaque ligne, donc l'humeur notée sur le téléphone et le texte écrit sur l'ordinateur se cumulent.
 */
interface Ligne { day: string; kind: "humeur" | "texte"; mood?: number; text?: string }
export interface Entree { id: string; day: string; mood?: number; text: string; textAt?: number }

const long = (k: string) => new Date(`${k}T12:00:00`).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

const ecrireHumeur = (day: string, mood: number) => save<Ligne>("prod_journal", { id: `${day}:humeur`, day, kind: "humeur", mood });
const ecrireTexte = (day: string, text: string) => save<Ligne>("prod_journal", { id: `${day}:texte`, day, kind: "texte", text });

/** Regroupe les lignes par jour, du plus récent au plus ancien. */
function parJour(lignes: (Ligne & { updatedAt: number })[]): Entree[] {
  const m = new Map<string, Entree>();
  for (const l of lignes) {
    const e = m.get(l.day) ?? { id: l.day, day: l.day, text: "" };
    if (l.kind === "humeur") e.mood = l.mood;
    else { e.text = l.text ?? ""; e.textAt = l.updatedAt; }
    m.set(l.day, e);
  }
  return [...m.values()].sort((a, b) => b.day.localeCompare(a.day));
}

/** Journal : humeur et texte du jour, navigation par jour, 30 derniers jours d'humeur, recherche. */
export function JournalTab() {
  const today = todayKey();
  const [day, setDay] = useState(today);
  const [q, setQ] = useState("");
  const entrees = useLiveQuery(async () => parJour(await alive<Ligne>("prod_journal").toArray()), []);
  const e = entrees?.find((x) => x.day === day);
  const derniers = Array.from({ length: 30 }, (_, i) => addDays(today, i - 29));
  const qn = q.trim().toLowerCase();
  const trouves = qn ? (entrees ?? []).filter((x) => x.text.toLowerCase().includes(qn)) : [];

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_18rem]">
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button className="btn btn-sm" onClick={() => setDay(addDays(day, -1))} aria-label="Jour précédent">←</button>
          <h3 className="font-semibold capitalize">{day === today ? "Aujourd'hui" : long(day)}</h3>
          <button className="btn btn-sm" onClick={() => setDay(addDays(day, 1))} disabled={day >= today} aria-label="Jour suivant">→</button>
          {day !== today && <button className="btn-ghost btn-sm" onClick={() => setDay(today)}>Aujourd'hui</button>}
        </div>
        <fieldset className="flex flex-wrap gap-1.5">
          <legend className="label mb-1">Humeur</legend>
          {HUMEURS.map((h) => (
            <label key={h.v} title={h.l} className={`chip cursor-pointer text-lg has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[var(--accent)] ${e?.mood === h.v ? "chip-on" : ""}`}>
              <input type="radio" name="humeur" className="sr-only" checked={e?.mood === h.v} aria-label={h.l} onChange={() => ecrireHumeur(day, h.v)} />{h.e}
            </label>
          ))}
        </fieldset>
        {entrees && <Texte key={day} day={day} initial={e?.text ?? ""} />}
      </div>
      <aside className="flex flex-col gap-4">
        <section aria-label="Humeur des 30 derniers jours">
          <h3 className="mb-2 text-sm font-semibold">30 derniers jours</h3>
          <div className="grid grid-cols-10 gap-1">
            {derniers.map((k) => {
              const x = entrees?.find((y) => y.day === k);
              const h = HUMEURS.find((y) => y.v === x?.mood);
              return (
                <button key={k} onClick={() => setDay(k)} aria-label={`${long(k)} : ${h ? h.l : x?.text ? "écrit" : "rien"}`} aria-current={k === day ? "date" : undefined}
                  className={`grid aspect-square place-items-center rounded-md border text-sm ${k === day ? "border-[var(--accent)]" : "border-line"} ${x ? "bg-panel-2" : ""}`}>
                  {h?.e ?? (x?.text ? "·" : "")}
                </button>
              );
            })}
          </div>
        </section>
        <label className="label">Rechercher dans le journal<input type="search" className="input" value={q} onChange={(ev) => setQ(ev.target.value)} /></label>
        {qn && (
          <ul className="flex flex-col gap-1" aria-label="Résultats">
            {trouves.map((x) => <li key={x.id}><button className="w-full truncate rounded-lg px-2 py-1 text-left text-sm hover:bg-panel-2" onClick={() => setDay(x.day)}><span className="text-muted">{x.day}</span> {x.text.slice(0, 60)}</button></li>)}
            {!trouves.length && <li className="text-sm text-muted">Rien trouvé.</li>}
          </ul>
        )}
      </aside>
    </div>
  );
}

function Texte({ day, initial }: { day: string; initial: string }) {
  const [v, setV] = useState(initial);
  const pending = useRef<string | null>(null);
  // texte reçu d'un autre appareil ou onglet : affiché si rien n'est en attente d'enregistrement ici
  useEffect(() => { if (pending.current == null) setV(initial); }, [initial]);
  const timer = useRef<number | undefined>(undefined);
  const flush = () => {
    window.clearTimeout(timer.current);
    if (pending.current == null) return;
    const text = pending.current;
    pending.current = null;
    void ecrireTexte(day, text);
  };
  useEffect(() => {
    window.addEventListener("pagehide", flush);
    return () => { window.removeEventListener("pagehide", flush); flush(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <label className="label">Ce que je retiens de la journée
      <textarea className="input min-h-64 text-base leading-relaxed" value={v} placeholder="Quelques lignes suffisent. Sauvegarde automatique."
        onChange={(ev) => { setV(ev.target.value); pending.current = ev.target.value; window.clearTimeout(timer.current); timer.current = window.setTimeout(flush, 700); }} />
    </label>
  );
}
