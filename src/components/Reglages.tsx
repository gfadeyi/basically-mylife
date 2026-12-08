import { useState, type CSSProperties } from "react";
import { modules } from "../modules/registry";
import { DemarrageAuto } from "./Bureau";
import { ReglagesNotifications } from "./Notifications";
import { ACCENTS, accentOf, setPrefs, usePrefs, type Theme } from "../core/prefs";

const THEMES: { id: Theme; label: string }[] = [{ id: "sombre", label: "Sombre" }, { id: "clair", label: "Clair" }, { id: "auto", label: "Comme le système" }];

/** Page Réglages (#/reglages) : prénom, thème, animations, couleur de chaque module. Tout est synchronisé. */
export function Reglages() {
  const p = usePrefs();
  const [name, setName] = useState<string | null>(null);
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <a href="#/donnees" className="card flex-row items-center justify-between gap-3 py-3 lg:col-span-2 hover:border-[var(--accent)]">
        <span><strong className="block text-sm">Données</strong><span className="text-sm text-muted">Corbeille (30 jours), sauvegardes automatiques, export et import</span></span>
        <span aria-hidden="true">›</span>
      </a>
      <section className="card gap-4" aria-label="Profil et apparence">
        <h2 className="text-base font-semibold">Profil et apparence</h2>
        <label className="flex flex-col gap-1"><span className="label">Prénom ou surnom (affiché dans le bonjour)</span>
          <input className="input max-w-xs" maxLength={40} value={name ?? p.name ?? ""} onChange={(e) => setName(e.target.value)}
            onBlur={() => { if (name != null) void setPrefs(() => ({ name: name.trim() || undefined })).then(() => setName(null)); }} /></label>
        <fieldset className="flex flex-col gap-2">
          <legend className="label mb-1">Thème</legend>
          <div className="flex flex-wrap gap-2">
            {THEMES.map((t) => (
              <label key={t.id} className={`chip cursor-pointer has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[var(--accent)] ${p.theme === t.id ? "chip-on" : ""}`}>
                <input type="radio" name="theme" className="sr-only" checked={p.theme === t.id} onChange={() => setPrefs(() => ({ theme: t.id }))} />{t.label}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="flex items-center gap-3 text-sm">
          <input type="checkbox" className="h-4 w-4 accent-[var(--accent)]" checked={p.motion} onChange={(e) => { const motion = e.target.checked; void setPrefs(() => ({ motion })); }} />
          Animations (toujours réduites si ton système demande moins de mouvement)
        </label>
      </section>

      <section className="card gap-4" aria-label="Couleurs des modules">
        <h2 className="text-base font-semibold">Couleur de chaque module</h2>
        <ul className="flex flex-col gap-3">
          {modules.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center gap-3">
              <span className="w-28 text-sm">{m.name}</span>
              <fieldset className="flex gap-1.5">
                <legend className="sr-only">Couleur de {m.name}</legend>
                {/* vrais boutons radio : un seul arrêt Tab par module, flèches pour changer */}
                {ACCENTS.map((a) => {
                  const on = accentOf(m, p) === a.id;
                  return (
                    <label key={a.id} title={a.label} className={`h-7 w-7 cursor-pointer rounded-full border-2 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-text has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-panel ${on ? "border-text" : "border-transparent"}`} style={{ background: a.id } as CSSProperties}>
                      <input type="radio" name={`accent-${m.id}`} className="sr-only" checked={on} aria-label={a.label}
                        onChange={() => setPrefs((x) => ({ accents: { ...x.accents, [m.id]: a.id } }))} />
                    </label>
                  );
                })}
              </fieldset>
              {p.accents[m.id] && <button className="btn-ghost btn-sm" onClick={() => setPrefs((x) => { const { [m.id]: _, ...rest } = x.accents; return { accents: rest }; })}>Par défaut</button>}
            </li>
          ))}
        </ul>
      </section>
      <ReglagesNotifications />
      <DemarrageAuto />
    </div>
  );
}
