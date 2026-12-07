import { useMemo, useState } from "react";
import { patch } from "../../../core/db";
import { T, useApplications, useOffers, useSources } from "../data";
import { applicationForOffer, MANUAL_SOURCES } from "../cv";
import { Workbench } from "./Workbench";
import { MatchBadge } from "./MatchBadge";
import { PROFILE_LIST, type ProfileId } from "../profiles";
import type { JobOffer, OfferStatus } from "../types";
import { runVeille, addSource, type RunResult } from "../veille/run";
import { ADAPTERS } from "../veille/adapters";
import { remove } from "../../../core/db";
import { ExtLink, Field, Input, ProfileBadge, Select, cx, fmtDate } from "./ui";

/** Veille d'offres : liste classée par profil et par score, actions garder / ignorer / candidater. */
export function OffersPanel() {
  const offers = useOffers();
  const [tab, setTab] = useState<OfferStatus>("new");
  const [profile, setProfile] = useState<ProfileId | "all">("all");
  const [idfOnly, setIdfOnly] = useState(true);
  const [running, setRunning] = useState(false);
  const [results, setResults] = useState<RunResult[] | null>(null);
  const [showSources, setShowSources] = useState(false);

  const found = useMemo(() => offers.filter((o) => !MANUAL_SOURCES.includes(o.sourceId)), [offers]);
  const lastRun = useSources().map((s) => s.lastRunAt).filter(Boolean).sort().at(-1);
  const list = useMemo(() => found
    .filter((o) => o.status === tab)
    .filter((o) => profile === "all" || o.profile === profile)
    .filter((o) => !idfOnly || o.inIdf)
    .sort((a, b) => b.score - a.score || (b.publishedAt ?? "").localeCompare(a.publishedAt ?? "")), [offers, tab, profile, idfOnly]);

  const [runError, setRunError] = useState<string | null>(null);
  async function run() {
    setRunning(true); setRunError(null);
    try { setResults(await runVeille()); }
    catch (e) { setResults(null); setRunError(e instanceof Error ? e.message : String(e)); }
    finally { setRunning(false); }
  }

  return (
    <div className="flex min-h-0 flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        {(["new", "saved", "ignored", "converted"] as OfferStatus[]).map((s) => (
          <button key={s} onClick={() => setTab(s)}
            className={cx("rounded-full px-3 py-1 text-xs", tab === s ? "bg-[color-mix(in_oklab,var(--accent)_18%,transparent)] text-[var(--accent)]" : "bg-white/5 text-muted")}>
            {{ new: "Nouvelles", saved: "Gardées", ignored: "Ignorées", converted: "Candidatées" }[s]}
            <span className="ml-1 text-muted">{found.filter((o) => o.status === s).length}</span>
          </button>
        ))}
        <Select value={profile} onChange={(e) => setProfile(e.target.value as ProfileId | "all")} className="!w-auto !py-1 text-xs">
          <option value="all">Tous profils</option>
          {PROFILE_LIST.map((p) => <option key={p.id} value={p.id}>{p.short}</option>)}
        </Select>
        <label className="flex items-center gap-1.5 text-xs text-muted">
          <input type="checkbox" checked={idfOnly} onChange={(e) => setIdfOnly(e.target.checked)} className="accent-[var(--accent)]" />
          Île-de-France uniquement
        </label>
        <div className="ml-auto flex gap-2">
          <button className="btn" onClick={() => setShowSources((v) => !v)}>Sources</button>
          <button className="btn-accent" onClick={run} disabled={running}>{running ? "Recherche…" : "Lancer la veille"}</button>
        </div>
      </div>

      <p className="text-xs text-muted">
        Recherche automatique 3 fois par jour (et à l'ouverture de l'app){lastRun ? ` · dernière : ${new Date(lastRun).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })}` : ""}.
      </p>

      {results && (
        <p className="text-xs text-muted">
          {results.length === 0 ? "Aucune source active : ajoute-en une dans « Sources »." :
            results.map((r) => r.error ? `${r.source} : erreur (${r.error})` : `${r.source} : ${r.added} nouvelle(s) sur ${r.fetched}`).join(" · ")}
        </p>
      )}

      {runError && <p className="text-xs text-coral" role="alert">Veille impossible : {runError}</p>}

      {showSources && <SourcesEditor />}

      <ul className="grid min-h-0 gap-2 overflow-y-auto">
        {list.length === 0 && <li className="py-10 text-center text-sm text-muted">Aucune offre ici pour l'instant.</li>}
        {list.map((o) => <OfferRow key={o.id} o={o} />)}
      </ul>
    </div>
  );
}

function OfferRow({ o }: { o: JobOffer }) {
  const setStatus = (status: OfferStatus) => patch<JobOffer>(T.offers, o.id, { status });
  const app = useApplications().find((a) => a.offerId === o.id);
  const [open, setOpen] = useState(false);
  const prepare = async () => { await applicationForOffer(o); setOpen(true); };
  return (
    <li className="rounded-2xl border border-line bg-ink/40 p-4">
      <div className="flex items-start gap-3">
        <div className={cx("grid size-10 shrink-0 place-items-center rounded-xl text-sm font-semibold",
          o.score >= 60 ? "bg-lime/15 text-lime" : o.score >= 30 ? "bg-[#f5c45e]/15 text-[#f5c45e]" : "bg-panel-2 text-muted")}>
          {o.score}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <ExtLink href={o.url} className="font-medium text-text">{o.title}</ExtLink>
            <ProfileBadge id={o.profile} />
            <MatchBadge title={o.title} description={o.description} />
          </div>
          <p className="mt-0.5 text-xs text-muted">
            {[o.company, o.location, o.publishedAt && fmtDate(o.publishedAt)].filter(Boolean).join(" · ")}
          </p>
          {o.matchedKeywords.length > 0 && (
            <p className="mt-2 flex flex-wrap gap-1">
              {o.matchedKeywords.slice(0, 8).map((k) => <span key={k} className="rounded-md bg-white/5 px-1.5 py-0.5 text-[10px] text-muted">{k}</span>)}
            </p>
          )}
        </div>
        <div className="flex shrink-0 flex-col gap-1.5 sm:flex-row">
          {o.url && <ExtLink href={o.url} className="btn">Postuler ↗</ExtLink>}
          {app
            ? <button className="btn-accent" onClick={() => setOpen((v) => !v)}>{open ? "Fermer" : app.cv_status === "cree" ? "CV prêt ✓" : "CV & message"}</button>
            : <button className="btn-accent" onClick={prepare}>Préparer ma candidature</button>}
          {o.status === "new" && <button className="btn" onClick={() => setStatus("saved")}>Garder</button>}
          {o.status !== "ignored" && o.status !== "converted" && <button className="btn" onClick={() => setStatus("ignored")}>Ignorer</button>}
          {o.status === "ignored" && <button className="btn" onClick={() => setStatus("new")}>Restaurer</button>}
        </div>
      </div>
      {open && app && <div className="mt-4 border-t border-line pt-4"><Workbench app={app} /></div>}
    </li>
  );
}

function SourcesEditor() {
  const sources = useSources();
  const [adapter, setAdapter] = useState("demo");
  const [name, setName] = useState("");
  const [config, setConfig] = useState<Record<string, string>>({});
  const a = ADAPTERS[adapter];

  return (
    <div className="rounded-2xl border border-line bg-ink/40 p-4">
      <ul className="mb-4 space-y-1.5">
        {sources.length === 0 && <li className="text-xs text-muted">Aucune source. Commence par « Démo » pour tester.</li>}
        {sources.map((s) => (
          <li key={s.id} className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={s.enabled} className="accent-[var(--accent)]"
              onChange={(e) => patch(T.sources, s.id, { enabled: e.target.checked })} />
            <span className="text-text">{s.name}</span>
            <span className="text-xs text-muted">{ADAPTERS[s.adapter]?.label ?? s.adapter}</span>
            {s.lastError ? <span className="truncate text-xs text-coral">{s.lastError}</span>
              : s.lastRunAt && <span className="text-xs text-muted">dernier passage {fmtDate(s.lastRunAt)}</span>}
            <button onClick={() => remove(T.sources, s.id)} className="ml-auto text-xs text-muted hover:text-coral">Retirer</button>
          </li>
        ))}
      </ul>
      <form className="grid gap-2 sm:grid-cols-3" onSubmit={async (e) => {
        e.preventDefault();
        await addSource(name || a.label, adapter, config);
        setName(""); setConfig({});
      }}>
        <Field label="Type"><Select value={adapter} onChange={(e) => { setAdapter(e.target.value); setConfig({}); }}>
          {Object.entries(ADAPTERS).map(([id, x]) => <option key={id} value={id}>{x.label}</option>)}
        </Select></Field>
        <Field label="Nom"><Input value={name} onChange={(e) => setName(e.target.value)} placeholder={a.label} /></Field>
        {a.fields.map((f) => (
          <Field key={f.key} label={f.label}>
            <Input type={f.secret ? "password" : "text"} placeholder={f.placeholder} value={config[f.key] ?? ""}
              onChange={(e) => setConfig((c) => ({ ...c, [f.key]: e.target.value }))} />
          </Field>
        ))}
        <div className="flex items-end"><button className="btn-accent" type="submit">Ajouter la source</button></div>
      </form>
    </div>
  );
}
