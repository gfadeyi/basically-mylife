import { useState, type FormEvent } from "react";
import { setPrefs, type Theme } from "../core/prefs";
import { pieger } from "../modules/productivity/focusEvent";

// Accueil vu sur cet appareil : ne revient pas, même avant que la synchro ait rapatrié les réglages.
const VU = "bml:accueil";
const dejaVu = () => { try { return !!localStorage.getItem(VU); } catch { return true; } };

/** Faut-il accueillir ? Pas de prénom ni d'accueil fait, et la synchro a eu le temps de rapatrier les réglages. */
export const aAccueillir = (p: { name?: string; accueil?: boolean }, syncPret: boolean) => syncPret && !p.name && !p.accueil && !dejaVu();

/** Premier lancement : prénom, thème et repères. Tout se change ensuite dans Réglages. */
export function Accueil() {
  const [name, setName] = useState("");
  const [theme, setTheme] = useState<Theme>("sombre");
  function finir(e?: FormEvent) {
    e?.preventDefault();
    const n = name.trim().slice(0, 40), t = theme; // lus maintenant : setPrefs écrit plus tard
    try { localStorage.setItem(VU, "1"); } catch { /* le réglage synchronisé suffit */ }
    void setPrefs(() => ({ ...(n ? { name: n } : {}), theme: t, accueil: true }));
  }
  return (
    <div data-overlay className="fixed inset-0 z-50 grid place-items-center bg-ink/80 p-4 backdrop-blur-sm">
      <form role="dialog" aria-modal="true" aria-labelledby="accueil-titre" onKeyDown={pieger} onSubmit={finir}
        className="flex w-full max-w-md flex-col gap-5 rounded-2xl border border-line bg-panel p-6 shadow-2xl" style={{ "--accent": "var(--color-lime)" } as React.CSSProperties}>
        <div>
          <h2 id="accueil-titre" className="text-xl font-semibold">Bienvenue</h2>
          <p className="mt-1 text-sm text-muted">Ton tableau de bord perso : tâches, école, sport, carrière… Deux réglages et c'est parti.</p>
        </div>
        <label className="flex flex-col gap-1">
          <span className="label">Ton prénom ou surnom</span>
          <input className="input" autoFocus maxLength={40} value={name} onChange={(e) => setName(e.target.value)} placeholder="Affiché dans le bonjour" />
        </label>
        <fieldset className="flex flex-col gap-2">
          <legend className="label mb-1">Thème</legend>
          <div className="flex flex-wrap gap-2">
            {([["sombre", "Sombre"], ["clair", "Clair"], ["auto", "Comme le système"]] as const).map(([v, l]) => (
              <label key={v} className={`chip cursor-pointer has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[var(--accent)] ${theme === v ? "chip-on" : ""}`}>
                <input type="radio" name="accueil-theme" className="sr-only" checked={theme === v} onChange={() => setTheme(v)} />{l}
              </label>
            ))}
          </div>
        </fieldset>
        <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
          <li><kbd>Ctrl</kbd> + <kbd>K</kbd> (ou « Rechercher ») : aller partout et tout ajouter.</li>
          <li>« Personnaliser » sur l'accueil : choisir et ranger tes tuiles.</li>
          <li>Tes données restent sur l'appareil ; connecte-toi au cloud pour les retrouver partout.</li>
        </ul>
        <div className="flex gap-2">
          <button className="btn btn-accent flex-1">C'est parti</button>
          <button type="button" className="btn-ghost" onClick={() => finir()}>Passer</button>
        </div>
      </form>
    </div>
  );
}
