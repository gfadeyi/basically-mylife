import { useEffect, useState, type FormEvent } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { alive, remove, save, table } from "../../core/db";
import { openExternal } from "../../core/platform";
import type { Shortcut, ShortcutCategory } from "./types";

const CATEGORIES: { id: ShortcutCategory; label: string }[] = [
  { id: "pro", label: "Pro" },
  { id: "dev", label: "Dev" },
  { id: "social", label: "Réseaux" },
  { id: "autre", label: "Autre" },
];

// Hypothèse : raccourcis de départ, modifiables/supprimables dans l'app.
const DEFAULTS: Omit<Shortcut, "order">[] = [
  { label: "LinkedIn", url: "https://www.linkedin.com/feed/", category: "pro" },
  { label: "France Travail", url: "https://candidat.francetravail.fr/offres/recherche", category: "pro" },
  { label: "Welcome to the Jungle", url: "https://www.welcometothejungle.com/fr/jobs", category: "pro" },
  { label: "Canva", url: "https://www.canva.com/", category: "pro" },
  { label: "GitHub", url: "https://github.com/", category: "dev" },
  { label: "MDN", url: "https://developer.mozilla.org/fr/", category: "dev" },
  { label: "PHP.net", url: "https://www.php.net/manual/fr/", category: "dev" },
  { label: "Claude", url: "https://claude.ai/", category: "dev" },
  { label: "Instagram", url: "https://www.instagram.com/", category: "social" },
  { label: "YouTube", url: "https://www.youtube.com/", category: "social" },
  { label: "Discord", url: "https://discord.com/app", category: "social" },
];

const SEEDED_KEY = "bml:shortcutsSeeded";

function favicon(url: string) {
  try {
    return `https://www.google.com/s2/favicons?sz=64&domain=${new URL(url).hostname}`;
  } catch {
    return "";
  }
}

export function ShortcutsTile() {
  const items = useLiveQuery(() => alive<Shortcut>("shortcuts").sortBy("order"), []);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ label: "", url: "", category: "pro" as ShortcutCategory });

  useEffect(() => {
    if (localStorage.getItem(SEEDED_KEY)) return;
    localStorage.setItem(SEEDED_KEY, "1");
    table<Shortcut>("shortcuts")
      .count()
      .then((n) => {
        // Ids fixes + date très ancienne : chaque appareil pose les mêmes raccourcis de départ sans créer
        // de doublons à la synchro, et toute modification ou suppression faite ailleurs l'emporte.
        if (n === 0)
          table<Shortcut>("shortcuts").bulkPut(
            DEFAULTS.map((d, i) => ({ ...d, order: i, id: `default:${d.url}`, updatedAt: 1, deleted: 0 as const })),
          );
      });
  }, []);

  async function add(e: FormEvent) {
    e.preventDefault();
    if (!form.label.trim() || !form.url.trim()) return;
    const url = /^https?:\/\//.test(form.url) ? form.url : `https://${form.url}`;
    await save<Shortcut>("shortcuts", { ...form, url, order: items?.length ?? 0 });
    setForm({ ...form, label: "", url: "" });
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto">
        {CATEGORIES.map((cat) => {
          const list = items?.filter((s) => s.category === cat.id) ?? [];
          if (!list.length) return null;
          return (
            <div key={cat.id} className="flex flex-wrap items-center gap-2">
              <span className="w-14 shrink-0 text-[11px] uppercase tracking-widest text-muted">{cat.label}</span>
              {list.map((s) => (
                <span key={s.id} className="relative">
                  <button
                    onClick={() => openExternal(s.url)}
                    title={s.url}
                    className="flex items-center gap-2 rounded-lg border border-line bg-panel-2 px-2.5 py-1.5 text-sm transition hover:-translate-y-px hover:border-[var(--accent)]"
                  >
                    <img
                      src={favicon(s.url)}
                      alt=""
                      className="h-4 w-4 rounded-sm"
                      loading="lazy"
                      onError={(e) => (e.currentTarget.style.display = "none")}
                    />
                    {s.label}
                  </button>
                  {editing && (
                    <button
                      onClick={() => remove("shortcuts", s.id)}
                      aria-label={`Supprimer ${s.label}`}
                      className="absolute -right-1.5 -top-1.5 grid h-4 w-4 place-items-center rounded-full bg-coral text-[10px] text-ink"
                    >
                      ×
                    </button>
                  )}
                </span>
              ))}
            </div>
          );
        })}
      </div>
      {editing ? (
        <form onSubmit={add} className="flex gap-2">
          <input className="input" placeholder="Nom" value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} />
          <input className="input" placeholder="URL" value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} />
          <select className="input w-32" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as ShortcutCategory })}>
            {CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>{c.label}</option>
            ))}
          </select>
          <button className="btn-accent">Ajouter</button>
          <button type="button" className="btn" onClick={() => setEditing(false)}>OK</button>
        </form>
      ) : (
        <button className="btn self-start" onClick={() => setEditing(true)}>Modifier</button>
      )}
    </div>
  );
}
