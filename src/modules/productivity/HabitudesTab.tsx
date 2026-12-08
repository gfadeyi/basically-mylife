import { useEffect, useState, type FormEvent } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { alive, patch, remove, save } from "../../core/db";
import { todayKey } from "../../core/platform";
import { addDays } from "./taches";
import { meilleureSerie, prevu, serie, taux } from "./vie";

export interface Habitude { name: string; days: number[]; createdDay: string; archived?: 0 | 1; order: number }
/** Coche d'une habitude un jour donné ; id = `<habitude>:<jour>` pour qu'une même case ne soit jamais doublée. */
export interface Coche { habit: string; day: string }

export const useHabitudes = () => useLiveQuery(() => alive<Habitude>("prod_habitudes").sortBy("order"), []);
export const useCoches = () => useLiveQuery(() => alive<Coche>("prod_habitudes_log").toArray(), []);

export const cocher = (h: string, day: string, on: boolean) =>
  on ? save<Coche>("prod_habitudes_log", { id: `${h}:${day}`, habit: h, day }) : remove("prod_habitudes_log", `${h}:${day}`);

const JOURS = [1, 2, 3, 4, 5, 6, 0].map((n) => ({ n, l: ["D", "L", "M", "M", "J", "V", "S"][n], long: ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"][n] }));
const court = (k: string) => new Date(`${k}T12:00:00`).toLocaleDateString("fr-FR", { weekday: "narrow" });

function Formulaire({ h, onDone }: { h?: Habitude & { id: string }; onDone: () => void }) {
  const [name, setName] = useState(h?.name ?? "");
  const [days, setDays] = useState<number[]>(h?.days ?? []);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    if (h) await patch<Habitude>("prod_habitudes", h.id, { name: name.trim(), days });
    else await save<Habitude>("prod_habitudes", { name: name.trim(), days, createdDay: todayKey(), order: Date.now() });
    onDone();
  }
  return (
    <form onSubmit={submit} className="panel flex flex-col gap-3 p-4" aria-label={h ? "Modifier l'habitude" : "Nouvelle habitude"}>
      <label className="label">Habitude<input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="ex. Lire 20 minutes" required autoFocus /></label>
      <fieldset className="flex flex-wrap gap-1.5">
        <legend className="label mb-1">Jours prévus (aucun = tous les jours)</legend>
        {JOURS.map(({ n, long }) => (
          <label key={n} className={`chip cursor-pointer capitalize has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[var(--accent)] ${days.includes(n) ? "chip-on" : ""}`}>
            <input type="checkbox" className="sr-only" checked={days.includes(n)} onChange={(e) => { const on = e.target.checked; setDays((x) => (on ? [...x, n] : x.filter((y) => y !== n))); }} />{long.slice(0, 3)}.
          </label>
        ))}
      </fieldset>
      <div className="flex gap-2">
        <button className="btn btn-accent">{h ? "Enregistrer" : "Ajouter"}</button>
        <button type="button" className="btn-ghost" onClick={onDone}>Annuler</button>
        {h && <button type="button" className="btn-ghost ml-auto" onClick={() => { void patch<Habitude>("prod_habitudes", h.id, { archived: h.archived ? 0 : 1 }); onDone(); }}>{h.archived ? "Réactiver" : "Archiver"}</button>}
        {h && <button type="button" className="btn-ghost hover:text-coral" onClick={() => { void remove("prod_habitudes", h.id); onDone(); }}>Supprimer l'habitude</button>}
      </div>
    </form>
  );
}

/** Vrai sur un écran d'au moins 640 px. */
function useLarge() {
  const mq = "(min-width: 640px)";
  const [large, setLarge] = useState(() => window.matchMedia(mq).matches);
  useEffect(() => {
    const m = window.matchMedia(mq), on = () => setLarge(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return large;
}

/** Habitudes : grille des derniers jours (7, ou 4 sur téléphone), séries, taux sur 30 jours. */
export function HabitudesTab() {
  const nb = useLarge() ? 7 : 4;
  const today = todayKey();
  const habitudes = useHabitudes();
  const coches = useCoches();
  const [edit, setEdit] = useState<(Habitude & { id: string }) | "new" | null>(null);
  const [archives, setArchives] = useState(false);
  const jours = Array.from({ length: nb }, (_, i) => addDays(today, i - nb + 1));
  const faitsDe = (id: string) => new Set((coches ?? []).filter((c) => c.habit === id).map((c) => c.day));
  const liste = (habitudes ?? []).filter((h) => !!h.archived === archives);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <button className={`chip ${archives ? "" : "chip-on"}`} aria-pressed={!archives} onClick={() => setArchives(false)}>En cours</button>
        <button className={`chip ${archives ? "chip-on" : ""}`} aria-pressed={archives} onClick={() => setArchives(true)}>Archivées</button>
        <button className="btn btn-accent ml-auto" onClick={() => setEdit("new")}>+ Habitude</button>
      </div>
      {edit && <Formulaire key={edit === "new" ? "new" : edit.id} h={edit === "new" ? undefined : edit} onDone={() => setEdit(null)} />}
      {liste.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full border-separate border-spacing-y-1 text-sm">
            <caption className="sr-only">Habitudes des {nb} derniers jours</caption>
            <thead>
              <tr className="text-xs text-muted">
                <th scope="col" className="text-left font-normal">Habitude</th>
                {jours.map((k) => <th key={k} scope="col" className="w-9 font-normal" title={k}><abbr title={new Date(`${k}T12:00:00`).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" })} className="no-underline">{court(k)}</abbr><span className="block tabular-nums">{Number(k.slice(8))}</span></th>)}
                <th scope="col" className="w-16 font-normal">Série</th>
                <th scope="col" className="w-16 font-normal max-sm:hidden">30 j</th>
              </tr>
            </thead>
            <tbody>
              {liste.map((h) => {
                const faits = faitsDe(h.id);
                const s = serie(faits, today, h.days, h.createdDay);
                return (
                  <tr key={h.id}>
                    <th scope="row" className="pr-2 text-left font-medium">
                      <button className="text-left hover:underline" onClick={() => setEdit(h)}>{h.name}</button>
                    </th>
                    {jours.map((k) => {
                      const p = prevu(k, h.days) && k >= h.createdDay;
                      const on = faits.has(k);
                      const label = `${h.name}, ${new Date(`${k}T12:00:00`).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric" })}`;
                      return (
                        <td key={k} className="text-center">
                          <button aria-label={label} aria-pressed={on} disabled={k > today || k < h.createdDay} onClick={() => cocher(h.id, k, !on)}
                            className={`h-8 w-8 rounded-lg border transition ${on ? "border-transparent bg-[var(--accent)] text-ink" : p ? "border-line hover:border-[var(--accent)]" : "border-dashed border-line/60 opacity-50"}`}>
                            {on ? "✓" : ""}
                          </button>
                        </td>
                      );
                    })}
                    <td className="text-center tabular-nums" title={`Meilleure série : ${meilleureSerie(faits, h.days)}`}>{s > 0 ? `🔥 ${s}` : "0"}</td>
                    <td className="text-center tabular-nums max-sm:hidden">{((t) => (t == null ? "—" : `${t} %`))(taux(faits, today, h.days, 30, h.createdDay))}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {habitudes && !liste.length && <p className="text-sm text-muted">{archives ? "Aucune habitude archivée." : "Aucune habitude. Ajoute-en une (lire, marcher, boire de l'eau…) et coche-la chaque jour. Pour archiver une habitude, clique sur son nom."}</p>}
      {archives && liste.length > 0 && <p className="text-xs text-muted">Une habitude archivée garde son historique. Clique sur son nom pour la réactiver ou la supprimer.</p>}
    </div>
  );
}

/** Tuile : habitudes du jour à cocher. */
export function HabitudesTile() {
  const today = todayKey();
  const habitudes = useHabitudes();
  const coches = useCoches();
  const duJour = (habitudes ?? []).filter((h) => !h.archived && prevu(today, h.days));
  const fait = new Set((coches ?? []).filter((c) => c.day === today).map((c) => c.habit));
  return (
    <div className="flex flex-col gap-2">
      {duJour.map((h) => (
        <label key={h.id} className="flex items-center gap-3 rounded-lg px-1.5 py-1 text-sm hover:bg-panel-2">
          <input type="checkbox" className="h-4 w-4 accent-[var(--accent)]" checked={fait.has(h.id)} onChange={(e) => { const on = e.target.checked; void cocher(h.id, today, on); }} />
          <span className={fait.has(h.id) ? "text-muted line-through" : ""}>{h.name}</span>
        </label>
      ))}
      {habitudes && !duJour.length && <p className="text-sm text-muted">Aucune habitude prévue aujourd'hui.</p>}
      <a href="#/productivity/habitudes" className="text-xs text-muted hover:text-text">Séries et historique</a>
    </div>
  );
}
