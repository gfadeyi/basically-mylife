import { useEffect, useMemo, useRef, useState } from "react";
import { ALLER, filtrer, type Commande } from "../core/commands";

/** Palette de commandes (Ctrl+K) : aller à une page ou un onglet, lancer une action. Clavier : ↑ ↓ Entrée Échap. */
export function Palette({ commandes, actions, onClose }: { commandes: Commande[]; actions: (q: string) => Commande[]; onClose: () => void }) {
  const [q, setQ] = useState("");
  const [i, setI] = useState(0);
  const [err, setErr] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const list = useMemo(() => [...filtrer(commandes, q), ...actions(q)].slice(0, 50), [q, commandes, actions]);
  const active = Math.min(i, Math.max(0, list.length - 1));

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    input.current?.focus();
    return () => before?.focus?.(); // on rend le focus là où il était
  }, []);
  useEffect(() => { document.getElementById(`cmd-${active}`)?.scrollIntoView({ block: "nearest" }); }, [active]);

  async function lancer(c?: Commande) {
    if (!c) return;
    try {
      if (c.href) window.location.hash = c.href.replace(/^#/, "");
      await c.run?.();
      onClose(); // fermée seulement si l'action a réussi : le texte tapé n'est pas perdu
    } catch {
      setErr("L'action n'a pas pu être faite. Réessaie.");
    }
  }

  return (
    <div className="fixed inset-0 z-50 grid place-items-start justify-center bg-ink/70 px-4 pt-[12vh] backdrop-blur-sm" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label="Palette de commandes" className="w-full max-w-lg overflow-hidden rounded-2xl border border-line bg-panel shadow-2xl">
        <input ref={input} value={q} onChange={(e) => { setQ(e.target.value); setI(0); }}
          role="combobox" aria-expanded="true" aria-controls="cmd-list" aria-activedescendant={list.length ? `cmd-${active}` : undefined} aria-autocomplete="list"
          aria-label="Rechercher une page ou une action" placeholder="Aller à… ou taper une tâche à ajouter"
          className="w-full border-b border-line bg-transparent px-4 py-3.5 text-base outline-none placeholder:text-muted"
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setI((active + 1) % Math.max(1, list.length)); }
            else if (e.key === "ArrowUp") { e.preventDefault(); setI((active - 1 + list.length) % Math.max(1, list.length)); }
            else if (e.key === "Enter") { e.preventDefault(); void lancer(list[active]); }
            else if (e.key === "Escape" || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k")) { e.preventDefault(); e.stopPropagation(); onClose(); }
            else if (e.key === "Tab") e.preventDefault(); // le focus reste dans la palette
          }} />
        <ul id="cmd-list" role="listbox" aria-label="Résultats" className="max-h-[50vh] overflow-y-auto p-1.5">
          {list.map((c, k) => (
            <li key={c.id} id={`cmd-${k}`} role="option" aria-selected={k === active} onMouseMove={() => setI(k)} onClick={() => lancer(c)}
              className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm ${k === active ? "bg-panel-2 text-text" : "text-muted"}`}>
              <span className="truncate">{c.label}</span>
              <span className="shrink-0 text-xs text-muted">{c.group}</span>
            </li>
          ))}
        </ul>
        {list.length === 0 && <p className="px-3 pb-6 pt-4 text-center text-sm text-muted">Rien ne correspond.</p>}
        {err && <p role="alert" className="px-4 pb-2 text-sm text-coral">{err}</p>}
        <p className="border-t border-line px-4 py-2 text-xs text-muted">↑ ↓ pour choisir · Entrée pour ouvrir · Échap pour fermer · <kbd>?</kbd> tous les raccourcis</p>
      </div>
    </div>
  );
}

export const LIGNES: [string, string][] = [
  ["Ctrl + K  ou  /", "Ouvrir la palette de commandes"],
  ["?", "Afficher cette aide"],
  ["Ctrl + ,", "Ouvrir les paramètres"],
  ...Object.entries(ALLER).map(([k, v]) => [`g puis ${k}`, `Aller à ${v.label}`] as [string, string]),
  ["Échap", "Fermer une fenêtre"],
];

/** Aide des raccourcis clavier (touche ?). */
export function AideRaccourcis({ onClose }: { onClose: () => void }) {
  const btn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    btn.current?.focus();
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "Tab") { e.preventDefault(); btn.current?.focus(); } // seul élément focalisable : le focus reste dans l'aide
    };
    window.addEventListener("keydown", esc);
    return () => { window.removeEventListener("keydown", esc); before?.focus?.(); };
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-ink/70 px-4 backdrop-blur-sm" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-labelledby="aide-titre" className="w-full max-w-md rounded-2xl border border-line bg-panel p-5 shadow-2xl">
        <div className="mb-3 flex items-center justify-between">
          <h2 id="aide-titre" className="text-base font-semibold">Raccourcis clavier</h2>
          <button ref={btn} className="btn-ghost btn-sm" onClick={onClose}>Fermer</button>
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
          {LIGNES.map(([k, v]) => (
            <div key={k} className="contents">
              <dt><kbd className="rounded border border-line bg-panel-2 px-1.5 py-0.5 font-mono text-xs">{k}</kbd></dt>
              <dd className="text-muted">{v}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}
