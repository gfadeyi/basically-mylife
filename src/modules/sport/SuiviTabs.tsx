import { useEffect, useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import Dexie, { type Table } from "dexie";
import { useLiveQuery } from "dexie-react-hooks";
import { alive, patch, remove, save, table, type Rec } from "../../core/db";
import { todayKey } from "../../core/platform";
import { LineChart } from "./charts";
import { KG_PER_LB, PLATES, T, e1rm, mondayOf, parseDay, platesFor, shiftDay, workLoad } from "./model";

const fmt = (n?: number) => (n == null ? "—" : String(Math.round(n * 10) / 10).replace(".", ","));
const num = (s: string) => {
  const v = s.trim() ? Number(s.replace(",", ".").replace(/[^\d.-]/g, "")) : NaN;
  return Number.isFinite(v) ? v : undefined;
};
const pace = (minPerKm: number) => `${Math.floor(minPerKm)}:${String(Math.round((minPerKm % 1) * 60)).padStart(2, "0")}`;
const dayLabel = (d: string) => parseDay(d).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" });
const Section = (p: { title: string; children: ReactNode; className?: string }) => (
  <section className={`flex min-w-0 flex-col gap-3 rounded-xl border border-line p-4 ${p.className ?? ""}`}>
    <h3 className="font-semibold">{p.title}</h3>
    {p.children}
  </section>
);

// ---------- Corps ----------

export interface BodyEntry {
  day: string;
  weight?: number; waist?: number; chest?: number; arm?: number; thigh?: number; hips?: number;
  sleep?: number; energy?: number; // 1..5
}
const MEASURES: [keyof BodyEntry, string][] = [["weight", "Poids (kg)"], ["waist", "Taille (cm)"], ["chest", "Poitrine (cm)"], ["arm", "Bras (cm)"], ["thigh", "Cuisse (cm)"], ["hips", "Hanches (cm)"]];

/** Photos de progression : base séparée, jamais envoyée au cloud (taille et vie privée). */
class LocalDb extends Dexie {
  photos!: Table<{ id: string; day: string; blob: Blob }, string>;
  constructor() {
    super("basically-mylife-local");
    this.version(1).stores({ photos: "id, day" });
  }
}
const local = new LocalDb();

async function shrink(file: File): Promise<Blob> {
  const img = await createImageBitmap(file);
  const s = Math.min(1, 1280 / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * s);
  c.height = Math.round(img.height * s);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  return new Promise((r) => c.toBlob((b) => r(b ?? file), "image/jpeg", 0.82));
}

function useBodyToday() {
  const today = todayKey();
  return useLiveQuery(async () => (await alive<BodyEntry>(T.body).filter((b) => b.day === today).first()) ?? null, [today]);
}

/** Met à jour (ou crée) la fiche du jour : une seule ligne par jour (relue en base, jamais d'après l'écran), synchronisée. */
async function setBody(_entry: Rec<BodyEntry> | null, changes: Partial<BodyEntry>) {
  const day = todayKey();
  const existing = await alive<BodyEntry>(T.body).filter((b) => b.day === day).first();
  if (existing) await patch<BodyEntry>(T.body, existing.id, changes);
  else await save<BodyEntry>(T.body, { id: `body-${day}`, day, ...changes });
}

export function CorpsTab() {
  const today = useBodyToday();
  const all = useLiveQuery(async () => (await alive<BodyEntry>(T.body).toArray()).sort((a, b) => b.day.localeCompare(a.day)), []);
  const [f, setF] = useState<Record<string, string>>({});
  const photos = useLiveQuery(() => local.photos.orderBy("day").reverse().toArray(), []);
  const [urls, setUrls] = useState<Record<string, string>>({});
  useEffect(() => {
    const u: Record<string, string> = {};
    for (const p of photos ?? []) u[p.id] = URL.createObjectURL(p.blob);
    setUrls(u);
    return () => Object.values(u).forEach(URL.revokeObjectURL);
  }, [photos]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const changes: Partial<BodyEntry> = {};
    for (const [k] of MEASURES) if (f[k]?.trim()) (changes as Record<string, number | undefined>)[k] = num(f[k]);
    if (Object.keys(changes).length) await setBody(today ?? null, changes);
    setF({});
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <Section title="Aujourd'hui">
        <div className="flex flex-col gap-2">
          <span className="label">Énergie du jour</span>
          <div className="flex gap-1.5" role="group" aria-label="Énergie du jour, de 1 à 5">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} className={`chip ${today?.energy === n ? "chip-on" : ""}`} aria-pressed={today?.energy === n} onClick={() => setBody(today ?? null, { energy: n })}>{n}</button>
            ))}
          </div>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <span className="label">Sommeil (h)</span>
          <input className="input w-20 py-1" inputMode="decimal" key={today?.sleep} defaultValue={today?.sleep ?? ""}
            onBlur={(e) => num(e.target.value) !== today?.sleep && setBody(today ?? null, { sleep: num(e.target.value) })} />
        </label>
        <form onSubmit={submit} className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {MEASURES.map(([k, l]) => (
            <label key={k} className="flex flex-col gap-1">
              <span className="label">{l}</span>
              <input className="input" inputMode="decimal" placeholder={fmt(today?.[k] as number | undefined)} value={f[k] ?? ""} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
            </label>
          ))}
          <button className="btn-accent col-span-2 sm:col-span-3 justify-self-start">Enregistrer</button>
        </form>
      </Section>

      <Section title="Poids">
        <LineChart points={(all ?? []).filter((b) => b.weight).map((b) => ({ day: b.day, value: b.weight! })).reverse()} unit="kg" label="Poids de corps" />
      </Section>

      <Section title="Mesures" className="lg:col-span-2">
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Tableau des mesures">
          <table className="w-full text-sm tabular-nums">
            <thead className="text-left text-muted">
              <tr><th className="py-1 pr-3 font-medium">Jour</th>{MEASURES.map(([k, l]) => <th key={k} className="py-1 pr-3 font-medium">{l}</th>)}<th className="py-1 pr-3 font-medium">Sommeil</th><th className="py-1 pr-3 font-medium">Énergie</th><th><span className="sr-only">Actions</span></th></tr>
            </thead>
            <tbody>
              {all?.slice(0, 30).map((b) => (
                <tr key={b.id} className="border-t border-line">
                  <td className="py-1 pr-3">{dayLabel(b.day)}</td>
                  {MEASURES.map(([k]) => <td key={k} className="py-1 pr-3">{fmt(b[k] as number | undefined)}</td>)}
                  <td className="py-1 pr-3">{fmt(b.sleep)}</td><td className="py-1 pr-3">{fmt(b.energy)}</td>
                  <td><button className="btn-ghost btn-sm" onClick={() => remove(T.body, b.id)} aria-label={`Supprimer les mesures du ${dayLabel(b.day)}`}>×</button></td>
                </tr>
              ))}
            </tbody>
          </table>
          {all?.length === 0 && <p className="text-sm text-muted">Aucune mesure : commence par ton poids du jour.</p>}
        </div>
      </Section>

      <Section title="Photos de progression" className="lg:col-span-2">
        <p className="text-sm text-muted">Gardées uniquement sur cet appareil, jamais envoyées dans le cloud.</p>
        <label className="btn cursor-pointer self-start">
          + Ajouter une photo
          <input type="file" accept="image/*" className="sr-only"
            onChange={async (e) => { const file = e.target.files?.[0]; if (file) await local.photos.add({ id: crypto.randomUUID(), day: todayKey(), blob: await shrink(file) }); e.target.value = ""; }} />
        </label>
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
          {photos?.map((p) => (
            <li key={p.id} className="relative">
              {urls[p.id] && <img src={urls[p.id]} alt={`Photo du ${dayLabel(p.day)}`} className="aspect-[3/4] w-full rounded-lg object-cover" />}
              <span className="absolute bottom-1 left-1 rounded bg-ink/80 px-1.5 text-xs">{dayLabel(p.day)}</span>
              <button className="absolute right-1 top-1 rounded bg-ink/80 px-2 text-sm" onClick={() => confirm("Supprimer cette photo ?") && local.photos.delete(p.id)} aria-label={`Supprimer la photo du ${dayLabel(p.day)}`}>×</button>
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
}

// ---------- Nutrition ----------

interface Food { day: string; kind: "repas" | "eau" | "favori"; name?: string; kcal?: number; protein?: number; ml?: number }
interface Targets { kcal: number; protein: number; water: number }
const DEFAULT_TARGETS: Targets = { kcal: 2500, protein: 140, water: 2500 };

function Meter({ label, value, target, unit }: { label: string; value: number; target: number; unit: string }) {
  const p = Math.min(100, (value / Math.max(1, target)) * 100);
  return (
    <div className="flex flex-col gap-1">
      <p className="flex items-baseline justify-between text-sm"><span>{label}</span><span className="tabular-nums text-muted">{fmt(value)} / {fmt(target)} {unit}</span></p>
      <div className="h-2.5 overflow-hidden rounded-full bg-panel-2" role="progressbar" aria-label={label} aria-valuenow={Math.min(Math.round(value), target)} aria-valuemin={0} aria-valuemax={target} aria-valuetext={`${fmt(value)} sur ${fmt(target)} ${unit}`}>
        <div className="h-full rounded-full bg-[var(--accent)]" style={{ width: `${p}%` }} />
      </div>
    </div>
  );
}

export function NutritionTab() {
  const day = todayKey();
  const foods = useLiveQuery(() => alive<Food>(T.food).toArray(), []);
  const settings = useLiveQuery(() => table<Targets>(T.settings).get("nutrition"), []);
  const t = { ...DEFAULT_TARGETS, ...settings };
  const todays = foods?.filter((f) => f.day === day && f.kind !== "favori") ?? [];
  const favs = foods?.filter((f) => f.kind === "favori") ?? [];
  const sum = (k: "kcal" | "protein" | "ml") => todays.reduce((n, f) => n + (f[k] ?? 0), 0);
  const [m, setM] = useState({ name: "", kcal: "", protein: "", fav: false });

  async function addMeal(e: FormEvent) {
    e.preventDefault();
    const meal = { name: m.name.trim() || "Repas", kcal: num(m.kcal), protein: num(m.protein) };
    if (!meal.kcal && !meal.protein) return;
    await save<Food>(T.food, { day, kind: "repas", ...meal });
    if (m.fav) await save<Food>(T.food, { day: "", kind: "favori", ...meal });
    setM({ name: "", kcal: "", protein: "", fav: false });
  }
  const setTarget = (k: keyof Targets, v?: number) => v && save<Targets & { id: string }>(T.settings, { ...t, [k]: v, id: "nutrition" });

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <Section title="Aujourd'hui">
        <Meter label="Calories" value={sum("kcal")} target={t.kcal} unit="kcal" />
        <Meter label="Protéines" value={sum("protein")} target={t.protein} unit="g" />
        <Meter label="Hydratation" value={sum("ml")} target={t.water} unit="ml" />
        <div className="flex flex-wrap gap-2">
          <button className="btn-accent" onClick={() => save<Food>(T.food, { day, kind: "eau", ml: 250 })}>+250 ml</button>
          {todays.some((f) => f.kind === "eau") && (
            <button className="btn-ghost" onClick={() => { const last = todays.filter((f) => f.kind === "eau").at(-1); if (last) void remove(T.food, (last as Rec<Food>).id); }}>Annuler 250 ml</button>
          )}
        </div>
      </Section>

      <Section title="Ajouter un repas">
        {favs.length > 0 && (
          <div className="flex flex-wrap gap-1.5" aria-label="Repas favoris">
            {favs.map((f) => (
              <span key={(f as Rec<Food>).id} className="flex items-center rounded-full border border-line">
                <button className="px-3 py-1 text-sm" onClick={() => save<Food>(T.food, { day, kind: "repas", name: f.name, kcal: f.kcal, protein: f.protein })}>
                  {f.name} <span className="text-muted">{fmt(f.kcal)} kcal</span>
                </button>
                <button className="px-2 text-muted hover:text-coral" onClick={() => remove(T.food, (f as Rec<Food>).id)} aria-label={`Retirer ${f.name} des favoris`}>×</button>
              </span>
            ))}
          </div>
        )}
        <form onSubmit={addMeal} className="grid grid-cols-2 gap-2">
          <label className="col-span-2 flex flex-col gap-1"><span className="label">Repas</span><input className="input" value={m.name} onChange={(e) => setM({ ...m, name: e.target.value })} placeholder="Ex. Poulet riz" /></label>
          <label className="flex flex-col gap-1"><span className="label">Calories</span><input className="input" inputMode="numeric" value={m.kcal} onChange={(e) => setM({ ...m, kcal: e.target.value })} /></label>
          <label className="flex flex-col gap-1"><span className="label">Protéines (g)</span><input className="input" inputMode="numeric" value={m.protein} onChange={(e) => setM({ ...m, protein: e.target.value })} /></label>
          <label className="col-span-2 flex items-center gap-2 text-sm"><input type="checkbox" checked={m.fav} onChange={(e) => setM({ ...m, fav: e.target.checked })} /> Garder en favori</label>
          <button className="btn col-span-2 justify-self-start">+ Ajouter</button>
        </form>
        <ul className="flex flex-col gap-1 text-sm">
          {todays.filter((f) => f.kind === "repas").map((f) => (
            <li key={(f as Rec<Food>).id} className="flex justify-between gap-2">
              <span>{f.name}</span>
              <span className="flex items-center gap-2 tabular-nums text-muted">{fmt(f.kcal)} kcal · {fmt(f.protein)} g
                <button className="btn-ghost btn-sm" onClick={() => remove(T.food, (f as Rec<Food>).id)} aria-label={`Supprimer ${f.name}`}>×</button>
              </span>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Objectifs" className="lg:col-span-2">
        <div className="flex flex-wrap gap-2">
          {([["kcal", "Calories / jour"], ["protein", "Protéines (g)"], ["water", "Eau (ml)"]] as [keyof Targets, string][]).map(([k, l]) => (
            <label key={k} className="flex flex-col gap-1">
              <span className="label">{l}</span>
              <input className="input w-32" inputMode="numeric" key={t[k]} defaultValue={t[k]} onBlur={(e) => num(e.target.value) !== t[k] && setTarget(k, num(e.target.value))} />
            </label>
          ))}
        </div>
      </Section>
    </div>
  );
}

// ---------- Cardio ----------

interface Cardio { day: string; type: string; minutes?: number; km?: number; steps?: number }
const CARDIO_TYPES = ["Course", "Vélo", "Marche", "Natation", "Rameur", "Autre"];

export function CardioTab() {
  const day = todayKey();
  const all = useLiveQuery(async () => (await alive<Cardio>(T.cardio).toArray()).sort((a, b) => b.day.localeCompare(a.day)), []);
  const [f, setF] = useState({ type: "Course", minutes: "", km: "" });
  const stepsToday = all?.find((c) => c.day === day && c.type === "Pas");
  const monday = mondayOf(day);
  const week = all?.filter((c) => c.day >= monday && c.day <= shiftDay(monday, 6) && c.type !== "Pas") ?? [];

  async function add(e: FormEvent) {
    e.preventDefault();
    if (!num(f.minutes) && !num(f.km)) return;
    await save<Cardio>(T.cardio, { day, type: f.type, minutes: num(f.minutes), km: num(f.km) });
    setF({ ...f, minutes: "", km: "" });
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <Section title="Pas du jour">
        <input className="input w-40 text-2xl font-semibold tabular-nums" inputMode="numeric" aria-label="Pas du jour" key={stepsToday?.steps} defaultValue={stepsToday?.steps ?? ""}
          onBlur={(e) => {
            const v = num(e.target.value);
            if (v === stepsToday?.steps) return;
            if (stepsToday) void (v ? patch<Cardio>(T.cardio, stepsToday.id, { steps: v }) : remove(T.cardio, stepsToday.id));
            else if (v) void save<Cardio>(T.cardio, { day, type: "Pas", steps: v });
          }} />
        <p className="text-sm text-muted">
          Cette semaine : {week.length} activité(s), {fmt(week.reduce((n, c) => n + (c.minutes ?? 0), 0))} min, {fmt(week.reduce((n, c) => n + (c.km ?? 0), 0))} km.
        </p>
      </Section>
      <Section title="Ajouter une activité">
        <form onSubmit={add} className="grid grid-cols-3 gap-2">
          <label className="flex flex-col gap-1"><span className="label">Type</span>
            <select className="input" value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>{CARDIO_TYPES.map((c) => <option key={c}>{c}</option>)}</select>
          </label>
          <label className="flex flex-col gap-1"><span className="label">Durée (min)</span><input className="input" inputMode="numeric" value={f.minutes} onChange={(e) => setF({ ...f, minutes: e.target.value })} /></label>
          <label className="flex flex-col gap-1"><span className="label">Distance (km)</span><input className="input" inputMode="decimal" value={f.km} onChange={(e) => setF({ ...f, km: e.target.value })} /></label>
          <button className="btn col-span-3 justify-self-start">+ Ajouter</button>
        </form>
      </Section>
      <Section title="Historique" className="lg:col-span-2">
        <ul className="flex flex-col gap-1 text-sm">
          {all?.slice(0, 40).map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-2">
              <span>{dayLabel(c.day)} · {c.type}</span>
              <span className="flex items-center gap-2 tabular-nums text-muted">
                {c.type === "Pas" ? `${c.steps ?? 0} pas` : `${c.minutes ? `${c.minutes} min` : ""}${c.km ? ` · ${fmt(c.km)} km` : ""}${c.km && c.minutes ? ` · ${pace(c.minutes / c.km)} min/km` : ""}`}
                <button className="btn-ghost btn-sm" onClick={() => remove(T.cardio, c.id)} aria-label={`Supprimer ${c.type} du ${dayLabel(c.day)}`}>×</button>
              </span>
            </li>
          ))}
          {all?.length === 0 && <li className="text-muted">Aucune activité pour l'instant.</li>}
        </ul>
      </Section>
    </div>
  );
}

// ---------- Outils ----------

const PLATE_COLOR: Record<number, string> = { 25: "var(--color-coral)", 20: "var(--color-sky)", 15: "var(--color-amber)", 10: "var(--color-lime)", 5: "var(--color-text)", 2.5: "var(--color-violet)", 1.25: "var(--color-muted)" };

export function OutilsTab() {
  const [total, setTotal] = useState("100");
  const [bar, setBar] = useState("20");
  const [kg, setKg] = useState("100");
  const [lb, setLb] = useState(fmt(100 / KG_PER_LB));
  const [rm, setRm] = useState({ load: "80", reps: "5", rpe: "8" });
  const res = platesFor(num(total) ?? 0, num(bar) ?? 20);
  const one = e1rm(num(rm.load) ?? 0, num(rm.reps) ?? 0, num(rm.rpe) ?? 10);
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      <Section title="Disques à charger">
        <div className="flex gap-2">
          <label className="flex flex-col gap-1"><span className="label">Charge totale (kg)</span><input className="input w-28" inputMode="decimal" value={total} onChange={(e) => setTotal(e.target.value)} /></label>
          <label className="flex flex-col gap-1"><span className="label">Barre (kg)</span><input className="input w-20" inputMode="decimal" value={bar} onChange={(e) => setBar(e.target.value)} /></label>
        </div>
        <p className="text-sm">De chaque côté : <strong>{res.side.length ? res.side.map(fmt).join(" + ") : "rien"}</strong></p>
        <div className="flex items-center gap-0.5" aria-hidden="true">
          <span className="h-2 w-16 rounded-l bg-muted" />
          {res.side.map((p, i) => (
            <span key={i} className="w-3 rounded-sm" style={{ height: `${28 + p * 2.4}px`, background: PLATE_COLOR[p] as CSSProperties["background"] }} />
          ))}
        </div>
        {res.rest > 0 && <p className="text-sm text-amber">Impossible à {fmt(res.rest)} kg près avec des disques de {PLATES.map(fmt).join(", ")} kg.</p>}
      </Section>
      <Section title="Convertisseur kg / lb">
        <label className="flex flex-col gap-1"><span className="label">Kilos</span>
          <input className="input" inputMode="decimal" value={kg} onChange={(e) => { setKg(e.target.value); setLb(fmt((num(e.target.value) ?? 0) / KG_PER_LB)); }} /></label>
        <label className="flex flex-col gap-1"><span className="label">Livres</span>
          <input className="input" inputMode="decimal" value={lb} onChange={(e) => { setLb(e.target.value); setKg(fmt((num(e.target.value) ?? 0) * KG_PER_LB)); }} /></label>
      </Section>
      <Section title="1RM estimé">
        <div className="grid grid-cols-3 gap-2">
          <label className="flex flex-col gap-1"><span className="label">Charge</span><input className="input" inputMode="decimal" value={rm.load} onChange={(e) => setRm({ ...rm, load: e.target.value })} /></label>
          <label className="flex flex-col gap-1"><span className="label">Reps</span><input className="input" inputMode="numeric" value={rm.reps} onChange={(e) => setRm({ ...rm, reps: e.target.value })} /></label>
          <label className="flex flex-col gap-1"><span className="label">RPE</span><input className="input" inputMode="decimal" value={rm.rpe} onChange={(e) => setRm({ ...rm, rpe: e.target.value })} /></label>
        </div>
        <p className="text-2xl font-semibold tabular-nums">{fmt(one)} kg</p>
        <p className="text-sm text-muted">Pour 5 reps à RPE 8 : {fmt(workLoad(one, 5, 8))} kg · 8 reps : {fmt(workLoad(one, 8, 8))} kg</p>
      </Section>
    </div>
  );
}
