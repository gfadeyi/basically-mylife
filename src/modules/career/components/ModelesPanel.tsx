import { useEffect, useState } from "react";
import { remove, save, table } from "../../../core/db";
import { T, useApplications, useModeles } from "../data";
import { openMail } from "../relance";
import { VARIABLES, remplir, type Modele, type ModeleKind } from "../suivi";
import { Card } from "./ui";

const KINDS: { id: ModeleKind; label: string }[] = [
  { id: "relance", label: "Relance" },
  { id: "remerciement", label: "Remerciement" },
  { id: "lettre", label: "Lettre de motivation" },
];

/** Onglet Modèles : lettres, relances et remerciements avec variables, remplis pour une candidature. */
export function ModelesPanel() {
  const modeles = useModeles();
  const apps = useApplications();
  const [sel, setSel] = useState<string>("defaut-0");
  const [appId, setAppId] = useState("");
  const m = modeles.find((x) => x.id === sel) ?? modeles[0];
  const app = apps.find((a) => a.id === appId);

  async function nouveau() {
    const r = await save<Modele>(T.templates, { kind: "lettre", name: "Nouveau modèle", subject: "", body: "Bonjour {contact},\n\n" });
    setSel(r.id);
  }
  if (!m) return null;
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[16rem_1fr]">
      <Card title="Modèles" action={<button className="btn btn-sm" onClick={nouveau}>+ Modèle</button>}>
        <ul className="flex flex-col gap-1">
          {modeles.map((x) => (
            <li key={x.id}>
              <button className={`w-full rounded-lg px-3 py-2 text-left text-sm ${x.id === m.id ? "bg-panel-2" : "hover:bg-panel-2/60"}`} aria-current={x.id === m.id} onClick={() => setSel(x.id)}>
                <span className="block truncate font-medium">{x.name}</span>
                <span className="block text-xs text-muted">{KINDS.find((k) => k.id === x.kind)?.label}</span>
              </button>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-muted">Les relances de l'onglet Candidatures utilisent « Première relance » et « Deuxième relance ».</p>
      </Card>
      {/* clé sur le contenu : « Rétablir » ou une modification venue d'un autre appareil recharge l'éditeur */}
      <Editeur key={`${m.id}:${m.name}:${m.subject}:${m.body}`} m={m} />
      <Card title="Remplir pour une candidature" className="lg:col-start-2">
        <label className="flex flex-col gap-1"><span className="label">Candidature à utiliser</span>
          <select className="input" value={appId} onChange={(e) => setAppId(e.target.value)}>
            <option value="">Choisir…</option>
            {apps.map((a) => <option key={a.id} value={a.id}>{a.company} · {a.position}</option>)}
          </select></label>
        {app && (
          <div className="mt-3 flex flex-col gap-2">
            {m.subject && <p className="text-sm"><span className="text-muted">Objet : </span>{remplir(m.subject, app)}</p>}
            <p className="whitespace-pre-wrap rounded-lg bg-panel-2/60 p-3 text-sm leading-relaxed" aria-label="Texte rempli">{remplir(m.body, app)}</p>
            <div className="flex flex-wrap gap-2">
              <button className="btn" onClick={() => navigator.clipboard.writeText(remplir(m.body, app))}>Copier le texte</button>
              <button className="btn-accent" onClick={() => openMail({ to: app.contactEmail ?? "", subject: remplir(m.subject ?? "", app), body: remplir(m.body, app) })}>Ouvrir dans ma messagerie</button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}

function Editeur({ m }: { m: Modele & { id: string; custom: boolean } }) {
  const [f, setF] = useState({ name: m.name, kind: m.kind, subject: m.subject ?? "", body: m.body });
  const [modifie, setModifie] = useState(false);
  const isDefault = m.id.startsWith("defaut-");
  const [stored, setStored] = useState(false);
  useEffect(() => { void table(T.templates).get(m.id).then((r) => setStored(!!r && !r.deleted)); }, [m.id, modifie]);
  // un modèle proposé modifié est enregistré sous son id : il remplace la version proposée partout
  async function enregistrer() {
    await save<Modele>(T.templates, { id: m.id, name: f.name.trim() || "Sans nom", kind: f.kind, subject: f.subject, body: f.body });
    setModifie(false);
  }
  return (
    <Card title="Modifier le modèle">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <label className="flex flex-col gap-1"><span className="label">Nom</span><input className="input" value={f.name} onChange={(e) => { setF({ ...f, name: e.target.value }); setModifie(true); }} /></label>
        <label className="flex flex-col gap-1"><span className="label">Type</span>
          <select className="input" value={f.kind} disabled={isDefault} onChange={(e) => { setF({ ...f, kind: e.target.value as ModeleKind }); setModifie(true); }}>
            {KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
          </select></label>
        <label className="flex flex-col gap-1 sm:col-span-2"><span className="label">Objet de l'e-mail</span><input className="input" value={f.subject} onChange={(e) => { setF({ ...f, subject: e.target.value }); setModifie(true); }} /></label>
        <label className="flex flex-col gap-1 sm:col-span-2"><span className="label">Texte</span>
          <textarea className="input min-h-64 text-sm leading-relaxed" value={f.body} onChange={(e) => { setF({ ...f, body: e.target.value }); setModifie(true); }} /></label>
      </div>
      <p className="mt-2 text-xs text-muted">Variables : {VARIABLES.map((v) => <code key={v} className="mr-1.5 rounded bg-panel-2 px-1">{`{${v}}`}</code>)}« Bonjour {"{contact}"}, » devient « Bonjour, » sans contact.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button className="btn-accent" disabled={!modifie} onClick={enregistrer}>Enregistrer</button>
        {isDefault && stored && <button className="btn-ghost" onClick={() => { void remove(T.templates, m.id); setModifie(false); }}>Rétablir la version proposée</button>}
        {!isDefault && <button className="btn-ghost hover:text-coral" onClick={() => confirm(`Supprimer « ${m.name} » ?`) && remove(T.templates, m.id)}>Supprimer</button>}
      </div>
    </Card>
  );
}
