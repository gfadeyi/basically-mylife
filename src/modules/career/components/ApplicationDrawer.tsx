import { useEffect, useState, type FormEvent } from "react";
import { PROFILE_LIST, type ProfileId } from "../profiles";
import { STATUSES, type Application, type ApplicationStatus } from "../types";
import { addNote, markFollowedUp, statusChange } from "../automation";
import { createApplication, updateApplication } from "../data";
import { remove } from "../../../core/db";
import { T } from "../data";
import { CvPanel } from "./CvPanel";
import { KitPanel } from "./KitPanel";
import { InterviewPanel } from "./InterviewPanel";
import { RdvPanel } from "./RdvPanel";
import { openFollowupEmail } from "../relance";
import { ExtLink, Field, Input, ProfileBadge, Select, StatusBadge, Textarea, fmtDate } from "./ui";

type Draft = Partial<Application>;
const EMPTY: Draft = { company: "", position: "", status: "a_postuler" };

/** Panneau latéral : création (app = null) ou édition d'une candidature. */
export function ApplicationDrawer({ app, open, onClose }: { app: Application | null; open: boolean; onClose: () => void }) {
  const [d, setD] = useState<Draft>(EMPTY);
  const [note, setNote] = useState("");
  useEffect(() => { setD(app ?? EMPTY); setNote(""); }, [app, open]);
  if (!open) return null;

  const set = <K extends keyof Application>(k: K, v: Application[K]) => setD((x) => ({ ...x, [k]: v }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!d.company?.trim() || !d.position?.trim()) return;
    if (!app) {
      await createApplication(d as Application);
    } else {
      const { status, ...rest } = d;
      const auto = status && status !== app.status ? statusChange(app, status) : {};
      // une date de relance saisie à la main l'emporte sur la règle automatique
      const manual = d.nextFollowupAt !== app.nextFollowupAt ? { nextFollowupAt: d.nextFollowupAt } : {};
      await updateApplication(app.id, { ...rest, ...auto, ...manual, events: auto.events ?? app.events });
    }
    onClose();
  }

  async function saveNote() {
    if (!app || !note.trim()) return;
    const changes = addNote(app, note.trim());
    await updateApplication(app.id, changes);
    setD((x) => ({ ...x, ...changes }));
    setNote("");
  }

  const identity = (
    <>
      <Field label="Entreprise *"><Input required value={d.company ?? ""} onChange={(e) => set("company", e.target.value)} /></Field>
      <Field label="Poste *"><Input required value={d.position ?? ""} onChange={(e) => set("position", e.target.value)} /></Field>
      <Field label="Profil de CV">
        <Select value={d.profile ?? ""} onChange={(e) => set("profile", (e.target.value || undefined) as ProfileId)}>
          <option value="">Détection auto</option>
          {PROFILE_LIST.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
        </Select>
      </Field>
    </>
  );
  const details = (
    <>
      <Field label="Lien de l'offre" className="sm:col-span-2"><Input type="url" value={d.url ?? ""} onChange={(e) => set("url", e.target.value)} placeholder="https://" /></Field>
      <Field label="Lieu"><Input value={d.location ?? ""} onChange={(e) => set("location", e.target.value)} placeholder="Paris (75)" /></Field>
      <Field label="Rythme"><Input value={d.rhythm ?? ""} onChange={(e) => set("rhythm", e.target.value)} placeholder="3 sem. / 1 sem." /></Field>
      <Field label="Date d'envoi"><Input type="date" value={d.appliedAt ?? ""} onChange={(e) => set("appliedAt", e.target.value || undefined)} /></Field>
      <Field label="Contact"><Input value={d.contactName ?? ""} onChange={(e) => set("contactName", e.target.value)} /></Field>
      <Field label="E-mail du contact" className="sm:col-span-2"><Input type="email" value={d.contactEmail ?? ""} onChange={(e) => set("contactEmail", e.target.value)} /></Field>
      <Field label="Notes" className="sm:col-span-2"><Textarea rows={3} value={d.notes ?? ""} onChange={(e) => set("notes", e.target.value)} /></Field>
    </>
  );

  return (
    <div data-overlay className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm" onClick={onClose}>
      <aside onClick={(e) => e.stopPropagation()} aria-label={app ? `Candidature ${app.company}` : "Nouvelle candidature"}
        className="flex h-full w-full max-w-xl flex-col gap-5 overflow-y-auto border-l border-line bg-panel p-5 sm:p-6">
        <header className="flex items-start justify-between gap-4">
          {app ? (
            <div className="min-w-0 space-y-2">
              <h2 className="text-xl font-semibold">{app.company}</h2>
              <p className="text-sm text-muted">{app.position}{app.location ? ` · ${app.location}` : ""}</p>
              <div className="flex flex-wrap gap-2"><StatusBadge id={app.status} /><ProfileBadge id={app.profile} /></div>
            </div>
          ) : <h2 className="text-xl font-semibold">Nouvelle candidature</h2>}
          <button onClick={onClose} className="btn-ghost text-base" aria-label="Fermer">✕</button>
        </header>

        {app && (app.url || ["postule", "relance"].includes(app.status)) && (
          <div className="flex flex-wrap gap-2">
            {app.url && <ExtLink href={app.url} className="btn-accent">{app.kind === "spontanee" ? "Site de l'entreprise ↗" : "Voir l'offre ↗"}</ExtLink>}
            {["postule", "relance"].includes(app.status) && (
              <>
                <button type="button" className="btn" onClick={() => openFollowupEmail(app)}>Écrire la relance</button>
                <button type="button" className="btn" onClick={async () => { await updateApplication(app.id, markFollowedUp(app)); onClose(); }}>
                  J'ai relancé
                </button>
              </>
            )}
          </div>
        )}

        {app && <div className="space-y-3"><CvPanel app={app} /><KitPanel app={app} /><RdvPanel app={app} /><InterviewPanel app={app} /></div>}

        <form onSubmit={submit} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {!app && identity}
          <Field label="Statut">
            <Select value={d.status} onChange={(e) => set("status", e.target.value as ApplicationStatus)}>
              {STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </Select>
          </Field>
          <Field label="Prochaine relance"><Input type="date" value={d.nextFollowupAt ?? ""} onChange={(e) => set("nextFollowupAt", e.target.value || undefined)} /></Field>
          {app ? (
            <details className="more sm:col-span-2">
              <summary>Voir plus : entreprise, lien, contact, notes</summary>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">{identity}{details}</div>
            </details>
          ) : details}

          <div className="mt-1 flex flex-wrap gap-2 sm:col-span-2">
            <button className="btn-accent" type="submit">{app ? "Enregistrer" : "Ajouter"}</button>
            {app && (
              <button type="button" className="btn-ghost ml-auto hover:text-coral"
                onClick={async () => { await remove(T.apps, app.id); onClose(); }}>
                Supprimer
              </button>
            )}
          </div>
        </form>

        {app && (
          <details className="more">
            <summary>Historique ({d.events?.length ?? 0})</summary>
            <div className="mt-3 mb-4 flex gap-2">
              <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ajouter une note (appel, retour RH…)"
                onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), saveNote())} />
              <button type="button" className="btn" onClick={saveNote}>Noter</button>
            </div>
            <ol className="space-y-2 border-l border-line pl-4">
              {[...(d.events ?? [])].reverse().map((ev, i) => (
                <li key={i} className="text-sm">
                  <span className="mr-2 text-xs text-muted">{fmtDate(ev.at)}</span>
                  <span className={ev.type === "note" ? "text-text" : "text-muted"}>{ev.detail}</span>
                </li>
              ))}
            </ol>
          </details>
        )}
      </aside>
    </div>
  );
}
