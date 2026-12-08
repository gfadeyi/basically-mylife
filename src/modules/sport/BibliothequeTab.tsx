import { useState, type FormEvent } from "react";
import { patch, remove, save } from "../../core/db";
import { useCustomExercises } from "./data";
import { LIBRARY, MUSCLES, T, norm, type Exercise, type Muscle } from "./model";

/** Bibliothèque : exercices fournis + exercices perso (synchronisés), filtres par muscle et matériel. */
export function BibliothequeTab() {
  const custom = useCustomExercises() ?? [];
  const [q, setQ] = useState("");
  const [muscle, setMuscle] = useState<Muscle | "">("");
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const all = [...custom.map((c) => ({ ...c, custom: true })), ...LIBRARY.filter((l) => !custom.some((c) => norm(c.name) === norm(l.name)))];
  const shown = all
    .filter((e) => (!muscle || e.muscle === muscle || e.secondary?.includes(muscle)) && (!q || norm(`${e.name} ${e.equipment}`).includes(norm(q))))
    .sort((a, b) => a.name.localeCompare(b.name));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="label">Rechercher</span>
          <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nom ou matériel" />
        </label>
        <label className="flex flex-col gap-1">
          <span className="label">Muscle</span>
          <select className="input" value={muscle} onChange={(e) => setMuscle(e.target.value as Muscle | "")}>
            <option value="">Tous</option>
            {MUSCLES.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
        </label>
        <button className="btn" onClick={() => setEditing("new")}>+ Exercice perso</button>
      </div>
      {editing === "new" && <CustomForm onDone={() => setEditing(null)} />}
      <ul className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-3">
        {shown.map((e) => {
          const rec = custom.find((c) => c.name === e.name);
          return editing === rec?.id ? (
            <li key={e.name}><CustomForm initial={rec} onDone={() => setEditing(null)} /></li>
          ) : (
            <li key={e.name} className="flex flex-col gap-1 rounded-xl border border-line p-3">
              <p className="flex items-baseline justify-between gap-2">
                <span className="font-medium">{e.name}</span>
                {e.custom && <span className="badge">perso</span>}
              </p>
              <p className="text-xs text-muted">{e.muscle}{e.secondary?.length ? ` (+ ${e.secondary.join(", ")})` : ""} · {e.equipment}</p>
              {e.cues && <p className="text-sm">{e.cues}</p>}
              {rec && (
                <div className="flex gap-1">
                  <button className="btn-ghost btn-sm" onClick={() => setEditing(rec.id)}>Modifier</button>
                  <button className="btn-ghost btn-sm hover:text-coral" onClick={() => remove(T.exercises, rec.id)}>Supprimer</button>
                </div>
              )}
            </li>
          );
        })}
        {shown.length === 0 && <li className="text-sm text-muted">Aucun exercice ne correspond.</li>}
      </ul>
    </div>
  );
}

function CustomForm({ initial, onDone }: { initial?: Exercise & { id: string }; onDone: () => void }) {
  const [f, setF] = useState({ name: initial?.name ?? "", muscle: initial?.muscle ?? ("pectoraux" as Muscle), equipment: initial?.equipment ?? "", cues: initial?.cues ?? "" });
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!f.name.trim()) return;
    const data = { name: f.name.trim(), muscle: f.muscle, equipment: f.equipment.trim() || "Autre", cues: f.cues.trim() || undefined };
    if (initial) await patch<Exercise>(T.exercises, initial.id, data);
    else await save<Exercise>(T.exercises, data);
    onDone();
  }
  return (
    <form onSubmit={submit} className="grid grid-cols-1 gap-2 rounded-xl border border-line bg-panel p-3 sm:grid-cols-3">
      <label className="flex flex-col gap-1"><span className="label">Nom</span><input className="input" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
      <label className="flex flex-col gap-1">
        <span className="label">Muscle principal</span>
        <select className="input" value={f.muscle} onChange={(e) => setF({ ...f, muscle: e.target.value as Muscle })}>
          {MUSCLES.map((m) => <option key={m} value={m}>{m}</option>)}
        </select>
      </label>
      <label className="flex flex-col gap-1"><span className="label">Matériel</span><input className="input" value={f.equipment} onChange={(e) => setF({ ...f, equipment: e.target.value })} /></label>
      <label className="flex flex-col gap-1 sm:col-span-3"><span className="label">Consignes</span><input className="input" value={f.cues} onChange={(e) => setF({ ...f, cues: e.target.value })} /></label>
      <div className="flex gap-2 sm:col-span-3">
        <button className="btn-accent">Enregistrer</button>
        <button type="button" className="btn-ghost" onClick={onDone}>Annuler</button>
      </div>
    </form>
  );
}
