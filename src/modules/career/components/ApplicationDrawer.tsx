import { useEffect, useState, type FormEvent } from "react";
import { PROFILE_LIST, type ProfileId } from "../profiles";
import { STATUSES, type Application, type ApplicationStatus, type CvStatus } from "../types";
import { addNote, markFollowedUp, statusChange } from "../automation";
import { createApplication, updateApplication } from "../data";
import { remove } from "../../../core/db";
import { T } from "../data";
import { ExtLink, Field, Input, Select, Textarea, fmtDate } from "./ui";
import { PROFILES } from "../profiles";

type Draft = Partial<Application>;
const CV_STATUS: Record<CvStatus, string> = {
  a_generer: "à générer", apercu_pret: "aperçu prêt", valide: "validé", cree: "créé sur Canva", erreur: "erreur",
};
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

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm" onClick={onClose}>
      <aside onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-lg flex-col overflow-y-auto border-l border-line bg-panel p-6">
        <div className="mb-5 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-text">{app ? "Candidature" : "Nouvelle candidature"}</h2>
          <button onClick={onClose} className="text-muted hover:text-text" aria-label="Fermer">✕</button>
        </div>

        <form onSubmit={submit} className="grid grid-cols-2 gap-3">
          <Field label="Entreprise *"><Input required value={d.company ?? ""} onChange={(e) => set("company", e.target.value)} /></Field>
          <Field label="Poste *"><Input required value={d.position ?? ""} onChange={(e) => set("position", e.target.value)} /></Field>
          <Field label="Profil de CV">
            <Select value={d.profile ?? ""} onChange={(e) => set("profile", (e.target.value || undefined) as ProfileId)}>
              <option value="">Détection auto</option>
              {PROFILE_LIST.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
            </Select>
          </Field>
          <Field label="Statut">
            <Select value={d.status} onChange={(e) => set("status", e.target.value as ApplicationStatus)}>
              {STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
            </Select>
          </Field>
          <Field label="Lien de l'offre" className="col-span-2"><Input type="url" value={d.url ?? ""} onChange={(e) => set("url", e.target.value)} placeholder="https://" /></Field>
          <Field label="Lieu"><Input value={d.location ?? ""} onChange={(e) => set("location", e.target.value)} placeholder="Paris (75)" /></Field>
          <Field label="Rythme"><Input value={d.rhythm ?? ""} onChange={(e) => set("rhythm", e.target.value)} placeholder="3 sem. / 1 sem." /></Field>
          <Field label="Date d'envoi"><Input type="date" value={d.appliedAt ?? ""} onChange={(e) => set("appliedAt", e.target.value || undefined)} /></Field>
          <Field label="Prochaine relance"><Input type="date" value={d.nextFollowupAt ?? ""} onChange={(e) => set("nextFollowupAt", e.target.value || undefined)} /></Field>
          <Field label="Contact"><Input value={d.contactName ?? ""} onChange={(e) => set("contactName", e.target.value)} /></Field>
          <Field label="E-mail du contact"><Input type="email" value={d.contactEmail ?? ""} onChange={(e) => set("contactEmail", e.target.value)} /></Field>
          <Field label="Notes" className="col-span-2"><Textarea rows={3} value={d.notes ?? ""} onChange={(e) => set("notes", e.target.value)} /></Field>

          {d.profile && (
            <div className="col-span-2 rounded-xl border border-line bg-ink/40 p-3 text-xs">
              <p className="mb-1 text-muted">Angle de CV · {PROFILES[d.profile].cv.libelle}</p>
              <p className="font-medium text-text">{PROFILES[d.profile].cv.titre}</p>
              {app?.cv_url
                ? <ExtLink href={app.cv_url} className="mt-2 inline-block text-[var(--accent)]">CV adapté sur Canva ↗</ExtLink>
                : <p className="mt-1 text-muted">CV adapté : {CV_STATUS[app?.cv_status ?? "a_generer"]}</p>}
            </div>
          )}

          <div className="col-span-2 mt-2 flex flex-wrap gap-2">
            <button className="btn-accent" type="submit">{app ? "Enregistrer" : "Ajouter"}</button>
            {app && ["postule", "relance"].includes(app.status) && (
              <button type="button" className="btn" onClick={async () => { await updateApplication(app.id, markFollowedUp(app)); onClose(); }}>
                J'ai relancé
              </button>
            )}
            {app && (
              <button type="button" className="btn ml-auto text-coral hover:border-coral"
                onClick={async () => { await remove(T.apps, app.id); onClose(); }}>
                Supprimer
              </button>
            )}
          </div>
        </form>

        {app && (
          <div className="mt-8">
            <h3 className="mb-3 text-sm font-semibold text-text">Historique</h3>
            <div className="mb-4 flex gap-2">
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
          </div>
        )}
      </aside>
    </div>
  );
}
