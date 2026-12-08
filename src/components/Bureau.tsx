import { useEffect, useState } from "react";
import { isDesktop } from "../core/platform";

/** .exe : le raccourci global (Ctrl+Alt+Espace) et le menu de la barre système ouvrent la recherche. */
export function usePaletteBureau(ouvrir: () => void) {
  useEffect(() => {
    if (!isDesktop) return;
    let fin: (() => void) | undefined, stop = false;
    void import("@tauri-apps/api/event").then(({ listen }) => listen("palette", ouvrir)).then((u) => { if (stop) u(); else fin = u; });
    return () => { stop = true; fin?.(); };
  }, [ouvrir]);
}

/** Réglage propre à cet ordinateur (gardé par Windows, pas synchronisé) : lancer l'appli à l'ouverture de session. */
export function DemarrageAuto() {
  const [actif, setActif] = useState<boolean | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    if (!isDesktop) return;
    void import("@tauri-apps/plugin-autostart").then((a) => a.isEnabled()).then(setActif, () => setErr("Réglage indisponible."));
  }, []);
  if (!isDesktop) return null;
  async function basculer(v: boolean) {
    setErr("");
    try {
      const a = await import("@tauri-apps/plugin-autostart");
      await (v ? a.enable() : a.disable());
      setActif(await a.isEnabled());
    } catch { setErr("Impossible de changer ce réglage."); }
  }
  return (
    <section className="card gap-3 lg:col-span-2" aria-label="Appli PC">
      <h2 className="text-base font-semibold">Appli PC</h2>
      <label className="flex items-center gap-3 text-sm">
        <input type="checkbox" className="size-4 accent-[var(--accent)]" checked={!!actif} disabled={actif === null} onChange={(e) => void basculer(e.target.checked)} />
        Lancer avec Windows (discrètement, dans la barre système)
      </label>
      {err && <p role="alert" className="text-sm text-coral">{err}</p>}
      <ul className="list-disc pl-5 text-sm text-muted">
        <li>Fermer la fenêtre la range dans la barre système ; « Quitter » depuis son icône ferme l'appli.</li>
        <li><kbd>Ctrl</kbd> + <kbd>Alt</kbd> + <kbd>Espace</kbd>, depuis n'importe quelle appli : ouvre la recherche.</li>
      </ul>
    </section>
  );
}
