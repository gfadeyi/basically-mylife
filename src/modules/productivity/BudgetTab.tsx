import { useState, type FormEvent } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { alive, patch, remove, save } from "../../core/db";
import { todayKey } from "../../core/platform";
import { bilanMois, CATEGORIES, enveloppe, euros, historique, mois, parseMontant, versCsv, type Enveloppe, type Operation } from "./budget";

const cat = (id: string) => CATEGORIES.find((c) => c.id === id) ?? { id, label: id, emoji: "📦" };
const nomMois = (m: string) => new Date(`${m}-15T12:00:00`).toLocaleDateString("fr-FR", { month: "long", year: "numeric" });
const decaler = (m: string, n: number) => { const d = new Date(`${m}-15T12:00:00`); d.setMonth(d.getMonth() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };

function Formulaire({ o, m, onDone }: { o?: Operation & { id: string }; m: string; onDone: () => void }) {
  const [sens, setSens] = useState<"depense" | "revenu">(o && o.cents > 0 ? "revenu" : "depense");
  const [montant, setMontant] = useState(o ? (Math.abs(o.cents) / 100).toFixed(2).replace(".", ",") : "");
  const [label, setLabel] = useState(o?.label ?? "");
  const [category, setCategory] = useState(o?.category ?? "courses");
  // mois affiché autre que le mois courant : on date l'opération dans ce mois-là, pour qu'elle y apparaisse
  const [date, setDate] = useState(o?.date ?? (mois(todayKey()) === m ? todayKey() : `${m}-01`));
  const [err, setErr] = useState("");
  async function submit(e: FormEvent) {
    e.preventDefault();
    const c = parseMontant(montant);
    if (c == null || c <= 0) { setErr("Montant invalide : écris par exemple 12,50 (sans signe)."); return; }
    const f = { cents: sens === "depense" ? -c : c, label: label.trim() || cat(category).label, category, date };
    if (o) await patch<Operation>("prod_budget", o.id, f);
    else await save<Operation>("prod_budget", f);
    onDone();
  }
  return (
    <form onSubmit={submit} className="panel flex flex-col gap-3 p-4" aria-label={o ? "Modifier l'opération" : "Nouvelle opération"}>
      <fieldset className="flex gap-2">
        <legend className="label mb-1">Type</legend>
        {(["depense", "revenu"] as const).map((s) => (
          <label key={s} className={`chip cursor-pointer has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[var(--accent)] ${sens === s ? "chip-on" : ""}`}>
            <input type="radio" name="sens" className="sr-only" checked={sens === s} onChange={() => { setSens(s); if (s === "revenu") setCategory("revenus"); else if (category === "revenus") setCategory("courses"); }} />
            {s === "depense" ? "Dépense" : "Revenu"}
          </label>
        ))}
      </fieldset>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="label">Montant (€)<input className="input" inputMode="decimal" value={montant} onChange={(e) => { setMontant(e.target.value); setErr(""); }} placeholder="12,50" required aria-invalid={!!err} aria-describedby={err ? "budget-err" : undefined} autoFocus /></label>
        <label className="label">Date<input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} required /></label>
        <label className="label">Libellé<input className="input" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="ex. Supermarché" /></label>
        <label className="label">Catégorie
          <select className="input" value={category} onChange={(e) => setCategory(e.target.value)}>
            {CATEGORIES.filter((c) => (sens === "revenu") === (c.id === "revenus") || (sens === "revenu" && c.id === "autre")).map((c) => <option key={c.id} value={c.id}>{c.emoji} {c.label}</option>)}
          </select>
        </label>
      </div>
      {err && <p id="budget-err" role="alert" className="text-sm text-coral">{err}</p>}
      <div className="flex gap-2">
        <button className="btn btn-accent">{o ? "Enregistrer" : "Ajouter"}</button>
        <button type="button" className="btn-ghost" onClick={onDone}>Annuler</button>
        {o && <button type="button" className="btn-ghost ml-auto hover:text-coral" onClick={() => { void remove("prod_budget", o.id); onDone(); }}>Supprimer</button>}
      </div>
    </form>
  );
}

function Enveloppes({ ops, m, envs }: { ops: Operation[]; m: string; envs: (Enveloppe & { id: string })[] }) {
  const [edit, setEdit] = useState(false);
  const [erreurs, setErreurs] = useState<Record<string, boolean>>({});
  const plafond = (c: string) => envs.find((e) => e.category === c);
  // id = la catégorie : une seule enveloppe par catégorie, même entre deux appareils
  const fixer = (c: string, v: string) => {
    const cents = parseMontant(v);
    // montant illisible : on le signale et on garde le plafond actuel ; vide ou 0 : plafond retiré
    if (v.trim() && cents == null) { setErreurs((x) => ({ ...x, [c]: true })); return; }
    setErreurs((x) => ({ ...x, [c]: false }));
    if (!cents || cents <= 0) { if (plafond(c)) void remove("prod_budget_env", c); return; }
    if (plafond(c)?.cents !== cents) void save<Enveloppe>("prod_budget_env", { id: c, category: c, cents });
  };
  return (
    <section aria-label="Enveloppes" className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">Enveloppes du mois</h3>
        <button className="btn-ghost btn-sm" aria-pressed={edit} onClick={() => setEdit(!edit)}>{edit ? "Terminé" : "Modifier les plafonds"}</button>
      </div>
      {edit ? (
        <div className="grid gap-2 sm:grid-cols-2">
          {CATEGORIES.filter((c) => c.id !== "revenus").map((c) => (
            <label key={c.id} className="label flex-row flex-wrap items-center justify-between gap-2">{c.emoji} {c.label}
              {/* clé sur la valeur enregistrée : un plafond changé sur un autre appareil remplace l'affichage */}
              <input key={plafond(c.id)?.cents ?? "aucun"} className="input w-28 text-right" inputMode="decimal" placeholder="—" defaultValue={plafond(c.id) ? (plafond(c.id)!.cents / 100).toFixed(2).replace(".", ",") : ""}
                onBlur={(e) => fixer(c.id, e.target.value)} aria-label={`Plafond ${c.label} (€ par mois)`} aria-invalid={!!erreurs[c.id]} aria-describedby={erreurs[c.id] ? `err-${c.id}` : undefined} />
              {erreurs[c.id] && <span id={`err-${c.id}`} className="w-full text-right text-xs text-coral">Montant illisible, plafond inchangé.</span>}
            </label>
          ))}
        </div>
      ) : envs.length ? (
        <ul className="flex flex-col gap-3">
          {envs.map((e) => {
            const s = enveloppe(ops, m, e);
            const c = cat(e.category);
            return (
              <li key={e.id} className="flex flex-col gap-1">
                <div className="flex justify-between text-sm"><span>{c.emoji} {c.label}</span><span className={`tabular-nums ${s.depassee ? "text-coral" : "text-muted"}`}>{euros(s.depense)} / {euros(e.cents)}</span></div>
                <div className="h-2 overflow-hidden rounded-full bg-line" role="progressbar" aria-label={`Enveloppe ${c.label}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(Math.min(1, s.part) * 100)} aria-valuetext={s.depassee ? `Dépassée de ${euros(-s.reste)}` : `Reste ${euros(s.reste)}`}>
                  <div className="h-full" style={{ width: `${Math.min(1, s.part) * 100}%`, background: s.depassee ? "var(--color-coral)" : s.part > 0.8 ? "var(--color-amber)" : "var(--accent)" }} />
                </div>
                <p className={`text-xs ${s.depassee ? "text-coral" : "text-muted"}`}>{s.depassee ? `Dépassée de ${euros(-s.reste)}` : `Reste ${euros(s.reste)}`}</p>
              </li>
            );
          })}
        </ul>
      ) : <p className="text-sm text-muted">Aucun plafond. Fixe-en un par catégorie pour voir ce qu'il te reste.</p>}
    </section>
  );
}

/** Budget : opérations du mois, bilan, enveloppes, historique de 6 mois, export CSV. */
export function BudgetTab() {
  const [m, setM] = useState(() => mois(todayKey()));
  const ops = useLiveQuery(() => alive<Operation>("prod_budget").toArray(), []);
  const envs = useLiveQuery(() => alive<Enveloppe>("prod_budget_env").toArray(), []);
  const [edit, setEdit] = useState<(Operation & { id: string }) | "new" | null>(null);
  const all = ops ?? [];
  const b = bilanMois(all, m);
  const h = historique(all, m);
  const maxH = Math.max(1, ...h.map((x) => x.depenses));
  const duMois = all.filter((o) => mois(o.date) === m).sort((a, z) => z.date.localeCompare(a.date) || z.updatedAt - a.updatedAt);

  function exporter() {
    const url = URL.createObjectURL(new Blob(["﻿" + versCsv(all)], { type: "text/csv;charset=utf-8" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: `budget-${todayKey()}.csv` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-2">
        <button className="btn btn-sm" aria-label="Mois précédent" onClick={() => setM(decaler(m, -1))}>←</button>
        <h3 className="font-semibold capitalize">{nomMois(m)}</h3>
        <button className="btn btn-sm" aria-label="Mois suivant" onClick={() => setM(decaler(m, 1))}>→</button>
        <button className="btn ml-auto" onClick={exporter} disabled={!all.length}>Exporter (CSV)</button>
        <button className="btn btn-accent" onClick={() => setEdit("new")}>+ Opération</button>
      </div>
      {edit && <Formulaire key={edit === "new" ? `new-${m}` : edit.id} o={edit === "new" ? undefined : edit} m={m} onDone={() => setEdit(null)} />}

      <dl className="grid grid-cols-3 gap-3">
        <div className="panel p-3"><dt className="text-xs text-muted">Revenus</dt><dd className="text-lg font-semibold tabular-nums sm:text-2xl">{euros(b.revenus)}</dd></div>
        <div className="panel p-3"><dt className="text-xs text-muted">Dépenses</dt><dd className="text-lg font-semibold tabular-nums sm:text-2xl">{euros(b.depenses)}</dd></div>
        <div className="panel p-3"><dt className="text-xs text-muted">Solde</dt><dd className={`text-lg font-semibold tabular-nums sm:text-2xl ${b.solde < 0 ? "text-coral" : ""}`}>{euros(b.solde)}</dd></div>
      </dl>

      <div className="grid gap-5 lg:grid-cols-2">
        <Enveloppes ops={all} m={m} envs={envs ?? []} />
        <section aria-label="Dépenses par catégorie" className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold">Dépenses par catégorie</h3>
          {b.parCategorie.map((x) => (
            <div key={x.category} className="flex items-center gap-2 text-sm">
              <span className="w-32 shrink-0 truncate">{cat(x.category).emoji} {cat(x.category).label}</span>
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-line" aria-hidden="true"><div className="h-full bg-[var(--accent)]" style={{ width: `${(x.cents / b.depenses) * 100}%` }} /></div>
              <span className="w-24 shrink-0 text-right tabular-nums">{euros(x.cents)}</span>
            </div>
          ))}
          {!b.parCategorie.length && <p className="text-sm text-muted">Aucune dépense ce mois-ci.</p>}
          <figure className="mt-3 flex flex-col gap-1" aria-label="Dépenses des 6 derniers mois">
            <figcaption className="text-xs text-muted">6 derniers mois</figcaption>
            <div className="flex h-24 items-end gap-2">
              {h.map((x) => (
                <div key={x.mois} className="flex flex-1 flex-col items-center gap-1" title={`${nomMois(x.mois)} : ${euros(x.depenses)}`}>
                  <div className="w-full max-w-8 rounded-t" style={{ height: `${(x.depenses / maxH) * 72}px`, minHeight: 1, background: x.mois === m ? "var(--accent)" : "var(--color-line)" }} />
                  <span className="text-xs capitalize text-muted">{new Date(`${x.mois}-15T12:00:00`).toLocaleDateString("fr-FR", { month: "short" })}</span>
                </div>
              ))}
            </div>
            <ul className="sr-only">{h.map((x) => <li key={x.mois}>{nomMois(x.mois)} : {euros(x.depenses)}</li>)}</ul>
          </figure>
        </section>
      </div>

      <section aria-label="Opérations du mois">
        <h3 className="mb-2 text-sm font-semibold">Opérations ({duMois.length})</h3>
        <ul className="flex flex-col gap-0.5">
          {duMois.map((o) => (
            <li key={o.id}>
              <button className="flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-panel-2" onClick={() => setEdit(o)}>
                <span aria-hidden="true">{cat(o.category).emoji}</span>
                <span className="min-w-0 flex-1 truncate">{o.label}<span className="ml-2 text-xs text-muted">{new Date(`${o.date}T12:00:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}</span></span>
                <span className={`tabular-nums ${o.cents > 0 ? "text-mint" : ""}`}>{o.cents > 0 ? "+" : ""}{euros(o.cents)}</span>
              </button>
            </li>
          ))}
          {ops && !duMois.length && <li className="text-sm text-muted">Aucune opération ce mois-ci. Ajoute ta première dépense avec « + Opération ».</li>}
        </ul>
      </section>
    </div>
  );
}
