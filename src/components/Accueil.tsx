import { useState, type FormEvent } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "../core/db";
import { PREFS_TABLE, setPrefs, type Prefs, type Theme } from "../core/prefs";
import { pieger } from "../modules/productivity/focusEvent";
import { modules } from "../modules/registry";
import { OBLIGATOIRES_PROPRIO, type Role } from "../core/modulesActifs";

// Accueil vu sur cet appareil : ne revient pas, même avant que la synchro ait rapatrié les réglages.
const VU = "bml:accueil";
const dejaVu = () => { try { return !!localStorage.getItem(VU); } catch { return true; } };

/**
 * Rien d'autre que des réglages dans la base : vraiment un nouveau venu (un ancien utilisateur a des données).
 * Les éléments de départ posés par l'appli (raccourcis…) ont updatedAt = 1 et ne comptent pas.
 */
async function baseVide() {
  for (const t of db.tables) if (t.name !== PREFS_TABLE && (await t.where("updatedAt").above(1).count()) > 0) return false;
  return true;
}

/**
 * Faut-il accueillir ? Pas de prénom ni d'accueil fait, aucune donnée, et la synchro a eu le temps de rapatrier
 * les réglages et les données du compte (`syncPret`). La base n'est lue que dans ce cas.
 */
export function useAccueil(p: Pick<Prefs, "name" | "accueil">, syncPret: boolean): boolean {
  const candidat = syncPret && !p.name && !p.accueil && !dejaVu();
  return useLiveQuery(() => (candidat ? baseVide() : false), [candidat]) ?? false;
}

/** Premier lancement : prénom, thème et repères. Tout se change ensuite dans Paramètres. */
export function Accueil({ themeActuel, role }: { themeActuel: Theme; role: Role | null }) {
  const [name, setName] = useState("");
  const [theme, setTheme] = useState<Theme>(themeActuel);
  const [off, setOff] = useState<string[]>([]);
  /** « C'est parti » enregistre le prénom et le thème ; « Passer » ne touche à rien d'autre que la marque. */
  function finir(e: FormEvent | null, garder: boolean) {
    e?.preventDefault();
    const n = name.trim().slice(0, 40), t = theme, o = off.length < modules.length ? off : []; // lus maintenant : setPrefs écrit plus tard
    try { localStorage.setItem(VU, "1"); } catch { /* le réglage synchronisé suffit */ }
    void setPrefs(() => (garder ? { ...(n ? { name: n } : {}), ...(t !== themeActuel ? { theme: t } : {}), ...(o.length ? { modulesOff: o } : {}), accueil: true } : { accueil: true }));
  }
  return (
    <div data-overlay className="fixed inset-0 z-50 grid place-items-center bg-ink/80 p-4 backdrop-blur-sm">
      <form role="dialog" aria-modal="true" aria-labelledby="accueil-titre" onKeyDown={pieger} onSubmit={(e) => finir(e, true)}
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
        <fieldset className="flex flex-col gap-2">
          <legend className="label mb-1">Ce qui t'intéresse (modifiable dans Paramètres)</legend>
          <div className="flex flex-wrap gap-2">
            {modules.filter((m) => !(role === "owner" && OBLIGATOIRES_PROPRIO.includes(m.id))).map((m) => {
              const on = !off.includes(m.id);
              return (
                <label key={m.id} className={`chip cursor-pointer has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[var(--accent)] ${on ? "chip-on" : ""}`}>
                  <input type="checkbox" className="sr-only" checked={on} onChange={(e) => { const v = e.target.checked; setOff((x) => (v ? x.filter((i) => i !== m.id) : [...x, m.id])); }} />{m.name}
                </label>
              );
            })}
          </div>
        </fieldset>
        <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
          <li><kbd>Ctrl</kbd> + <kbd>K</kbd> (ou « Rechercher ») : aller partout et tout ajouter.</li>
          <li>« Personnaliser » sur l'accueil : choisir et ranger tes tuiles.</li>
          <li>Tes données restent sur l'appareil ; connecte-toi au cloud pour les retrouver partout.</li>
        </ul>
        <div className="flex gap-2">
          <button className="btn btn-accent flex-1">C'est parti</button>
          <button type="button" className="btn-ghost" onClick={() => finir(null, false)}>Passer</button>
        </div>
      </form>
    </div>
  );
}
