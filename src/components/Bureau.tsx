import { useEffect, useState } from "react";
import { isDesktop } from "../core/platform";

/** .exe : le raccourci global (Win+Alt+J) et le menu de la barre système ouvrent la recherche. */
export function usePaletteBureau(ouvrir: () => void) {
  useEffect(() => {
    if (!isDesktop) return;
    let fin: (() => void) | undefined, stop = false;
    void import("@tauri-apps/api/event").then(({ listen }) => listen("palette", ouvrir))
      .then((u) => { if (stop) u(); else fin = u; })
      .catch((e) => console.warn("Recherche depuis la barre système indisponible", e));
    return () => { stop = true; fin?.(); };
  }, [ouvrir]);
}

/** Réglage propre à cet ordinateur (gardé par Windows, pas synchronisé) : lancer l'appli à l'ouverture de session. */
export function DemarrageAuto() {
  const [actif, setActif] = useState<boolean | null>(null);
  const [err, setErr] = useState("");
  const [raccourci, setRaccourci] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    if (!isDesktop) return;
    void import("@tauri-apps/plugin-autostart").then((a) => a.isEnabled()).then(setActif, () => setErr("Réglage indisponible."));
    void import("@tauri-apps/api/core").then((c) => c.invoke<string | null>("raccourci_global")).then(setRaccourci, () => setRaccourci(null));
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
        {raccourci && <li><kbd>{raccourci.split("+").join(" + ")}</kbd>, depuis n'importe quelle appli : ouvre la recherche.</li>}
        {raccourci === null && <li>Raccourci global indisponible : une autre appli utilise déjà Win + Alt + J. La recherche reste dans le menu de l'icône.</li>}
      </ul>
    </section>
  );
}
