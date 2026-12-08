import { useState, type FormEvent } from "react";
import { patch, remove, save, type Rec } from "../../../core/db";
import { todayKey } from "../../../core/platform";
import { Markdown } from "../../../components/Markdown";
import { T, useApplications, useCompanies, useContacts, type Company, type Contact } from "../data";
import { Card, ExtLink, StatusBadge, fmtDate } from "./ui";

const same = (a?: string, b?: string) => !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();
const safeUrl = (u?: string) => (u && /^https?:\/\//i.test(u.trim()) ? u.trim() : undefined);

/** Onglet Contacts et entreprises : carnet de contacts (dernier et prochain échange) et fiches entreprise. */
export function ReseauPanel() {
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
      <Contacts />
      <Entreprises />
    </div>
  );
}

// ---------- Contacts ----------

const VIDE = { name: "", company: "", role: "", email: "", phone: "", linkedin: "", notes: "", lastContact: "", nextContact: "" };

function Contacts() {
  const contacts = useContacts();
  const [edit, setEdit] = useState<Rec<Contact> | "new" | null>(null);
  const [q, setQ] = useState("");
  const today = todayKey();
  const list = contacts.filter((c) => !q || `${c.name} ${c.company ?? ""} ${c.role ?? ""}`.toLowerCase().includes(q.toLowerCase()));
  const aRelancer = contacts.filter((c) => c.nextContact && c.nextContact <= today).length;
  return (
    <Card title="Contacts" action={<button className="btn-accent" onClick={() => setEdit("new")}>+ Contact</button>}>
      {aRelancer > 0 && <p className="mb-3 text-sm text-amber">{aRelancer} contact{aRelancer > 1 ? "s" : ""} à recontacter (date passée ou aujourd'hui).</p>}
      {edit && <ContactForm key={edit === "new" ? "new" : edit.id} c={edit === "new" ? null : edit} onDone={() => setEdit(null)} />}
      <input className="input mb-3" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher un contact" aria-label="Rechercher un contact" />
      <ul className="flex flex-col divide-y divide-line">
        {list.map((c) => (
          <li key={c.id} className="flex flex-wrap items-start gap-x-3 gap-y-1 py-2.5 text-sm">
            <div className="min-w-0 basis-full sm:basis-0 sm:flex-1">
              <p className="font-medium">{c.name}{c.role && <span className="font-normal text-muted"> · {c.role}</span>}</p>
              {c.company && <p className="text-muted">{c.company}</p>}
              <p className="flex flex-wrap gap-x-3 text-xs text-muted">
                {c.email && <a className="hover:text-text" href={`mailto:${c.email}`}>{c.email}</a>}
                {c.phone && <a className="hover:text-text" href={`tel:${c.phone.replace(/\s/g, "")}`}>{c.phone}</a>}
                {safeUrl(c.linkedin) && <ExtLink href={safeUrl(c.linkedin)}>LinkedIn</ExtLink>}
              </p>
            </div>
            <div className="mr-auto flex flex-col gap-1 text-xs sm:mr-0 sm:items-end">
              {c.lastContact && <span className="text-muted">Échange le {fmtDate(c.lastContact)}</span>}
              {c.nextContact && <span className={c.nextContact <= today ? "font-medium text-amber" : "text-muted"}>Recontacter le {fmtDate(c.nextContact)}</span>}
            </div>
            <div className="flex gap-1">
              <button className="btn-ghost btn-sm" onClick={() => patch<Contact>(T.contacts, c.id, { lastContact: today, nextContact: undefined })} aria-label={`Échange fait aujourd'hui avec ${c.name}`}>Fait</button>
              <button className="btn-ghost btn-sm" onClick={() => setEdit(c)} aria-label={`Modifier ${c.name}`}>Modifier</button>
            </div>
          </li>
        ))}
      </ul>
      {contacts.length === 0 && <p className="text-sm text-muted">Recruteurs, anciens de l'école, personnes croisées en salon : note quand recontacter chacun.</p>}
    </Card>
  );
}

function ContactForm({ c, onDone }: { c: Rec<Contact> | null; onDone: () => void }) {
  const [f, setF] = useState({ ...VIDE, ...Object.fromEntries(Object.entries(c ?? {}).filter(([, v]) => typeof v === "string")) });
  const companies = useCompanies();
  const field = (k: keyof typeof VIDE, label: string, type = "text") => (
    <label className="flex flex-col gap-1"><span className="label">{label}</span>
      <input className="input" type={type} value={f[k]} list={k === "company" ? "reseau-entreprises" : undefined} onChange={(e) => setF({ ...f, [k]: e.target.value })} required={k === "name"} /></label>
  );
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!f.name.trim()) return;
    const data = Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v.trim() || undefined])) as unknown as Contact;
    if (c) await patch<Contact>(T.contacts, c.id, data);
    else await save<Contact>(T.contacts, data);
    onDone();
  }
  return (
    <form onSubmit={submit} className="mb-4 grid grid-cols-1 gap-2 rounded-xl border border-line p-3 sm:grid-cols-2" aria-label={c ? `Modifier ${c.name}` : "Nouveau contact"}>
      {field("name", "Nom")}{field("role", "Rôle")}{field("company", "Entreprise")}{field("email", "E-mail", "email")}
      {field("phone", "Téléphone", "tel")}{field("linkedin", "Profil LinkedIn (lien)", "url")}{field("lastContact", "Dernier échange", "date")}{field("nextContact", "Recontacter le", "date")}
      <datalist id="reseau-entreprises">{companies.map((x) => <option key={x.id} value={x.name} />)}</datalist>
      <label className="flex flex-col gap-1 sm:col-span-2"><span className="label">Notes</span><textarea className="input" rows={2} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></label>
      <div className="flex gap-2 sm:col-span-2">
        <button className="btn-accent">Enregistrer</button>
        <button type="button" className="btn-ghost" onClick={onDone}>Annuler</button>
        {c && <button type="button" className="btn-ghost ml-auto hover:text-coral" onClick={() => { if (confirm(`Supprimer ${c.name} ?`)) { void remove(T.contacts, c.id); onDone(); } }}>Supprimer</button>}
      </div>
    </form>
  );
}

// ---------- Entreprises ----------

function Entreprises() {
  const companies = useCompanies();
  const apps = useApplications();
  const [name, setName] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  // entreprises des candidatures sans fiche : proposées en un clic
  const sansFiche = [...new Set(apps.map((a) => a.company.trim()).filter((n) => n && n !== "À préciser" && !companies.some((c) => same(c.name, n))))].sort();
  async function add(n: string) {
    const v = n.trim();
    if (!v || companies.some((c) => same(c.name, v))) return;
    const c = await save<Company>(T.companies, { name: v });
    setName("");
    setOpen(c.id);
  }
  const current = companies.find((c) => c.id === open);
  return (
    <Card title="Entreprises">
      <form className="mb-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); void add(name); }}>
        <input className="input min-w-0 flex-1" value={name} onChange={(e) => setName(e.target.value)} placeholder="Nom de l'entreprise" aria-label="Nouvelle fiche entreprise" />
        <button className="btn">+ Fiche</button>
      </form>
      {sansFiche.length > 0 && (
        <p className="mb-3 flex flex-wrap items-center gap-1.5 text-sm text-muted">Sans fiche :
          {sansFiche.slice(0, 8).map((n) => <button key={n} className="chip" onClick={() => add(n)}>+ {n}</button>)}
        </p>
      )}
      <ul className="flex flex-wrap gap-1.5">
        {companies.map((c) => (
          <li key={c.id}><button className={`chip ${open === c.id ? "chip-on" : ""}`} aria-pressed={open === c.id} onClick={() => setOpen(open === c.id ? null : c.id)}>
            {c.name}{c.rating ? ` · ${"★".repeat(c.rating)}` : ""}
          </button></li>
        ))}
      </ul>
      {current && <FicheEntreprise key={current.id} c={current} onClose={() => setOpen(null)} />}
      {companies.length === 0 && sansFiche.length === 0 && <p className="text-sm text-muted">Une fiche par entreprise : site, secteur, ce que tu as appris, ton avis. Les candidatures et contacts liés s'y affichent.</p>}
    </Card>
  );
}

function FicheEntreprise({ c, onClose }: { c: Rec<Company>; onClose: () => void }) {
  const apps = useApplications().filter((a) => same(a.company, c.name));
  const contacts = useContacts().filter((x) => same(x.company, c.name));
  const [notes, setNotes] = useState(c.notes ?? "");
  const [edit, setEdit] = useState(!c.notes);
  const up = (ch: Partial<Company>) => patch<Company>(T.companies, c.id, ch);
  const site = safeUrl(c.website);
  return (
    <section className="mt-4 flex flex-col gap-3 rounded-xl border border-line p-4" aria-label={`Fiche ${c.name}`}>
      <header className="flex flex-wrap items-center gap-2">
        <h3 className="mr-auto text-lg font-semibold">{c.name}</h3>
        <div className="flex" role="radiogroup" aria-label="Mon avis">
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} role="radio" aria-checked={c.rating === n} aria-label={`${n} sur 5`} className={`px-0.5 text-lg ${n <= (c.rating ?? 0) ? "text-amber" : "text-line"}`} onClick={() => up({ rating: c.rating === n ? undefined : n })}>★</button>
          ))}
        </div>
        <button className="btn-ghost btn-sm" onClick={onClose}>Fermer</button>
      </header>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <label className="flex flex-col gap-1"><span className="label">Site</span><input className="input" type="url" defaultValue={c.website} onBlur={(e) => up({ website: e.target.value.trim() || undefined })} /></label>
        <label className="flex flex-col gap-1"><span className="label">Secteur</span><input className="input" defaultValue={c.sector} onBlur={(e) => up({ sector: e.target.value.trim() || undefined })} /></label>
        <label className="flex flex-col gap-1"><span className="label">Taille</span><input className="input" defaultValue={c.size} onBlur={(e) => up({ size: e.target.value.trim() || undefined })} placeholder="PME, 200 personnes…" /></label>
      </div>
      {site && <ExtLink href={site} className="text-sm text-muted">{site}</ExtLink>}
      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between"><span className="label">Notes (Markdown)</span>
          <button className="btn-ghost btn-sm" onClick={() => { if (edit) void up({ notes: notes.trim() || undefined }); setEdit(!edit); }}>{edit ? "Aperçu" : "Modifier"}</button></div>
        {edit
          ? <textarea className="input min-h-32 text-sm" value={notes} onChange={(e) => setNotes(e.target.value)} onBlur={() => up({ notes: notes.trim() || undefined })} aria-label={`Notes sur ${c.name}`} placeholder={"Produits, valeurs, actualité, stack technique…\n- point fort\n- question à poser"} />
          : <div className="rounded-lg bg-panel-2/60 p-3 text-sm"><Markdown text={notes} /></div>}
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div><p className="label mb-1">Candidatures ({apps.length})</p>
          <ul className="flex flex-col gap-1 text-sm">{apps.map((a) => <li key={a.id} className="flex items-center gap-2"><StatusBadge id={a.status} /><span className="truncate">{a.position}</span></li>)}</ul></div>
        <div><p className="label mb-1">Contacts ({contacts.length})</p>
          <ul className="flex flex-col gap-1 text-sm">{contacts.map((x) => <li key={x.id}>{x.name}{x.role && <span className="text-muted"> · {x.role}</span>}</li>)}</ul></div>
      </div>
      <button className="btn-ghost btn-sm self-start hover:text-coral" onClick={() => { if (confirm(`Supprimer la fiche ${c.name} ?`)) { void remove(T.companies, c.id); onClose(); } }}>Supprimer la fiche</button>
    </section>
  );
}
