import { useEffect, useState } from "react";
import { isDesktop } from "../core/platform";
import { Interrupteur } from "./Interrupteur";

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

// Fermer = ranger dans la barre système : propre à cet ordinateur (pas synchronisé), activé par défaut.
const FERMER = "bml:fermer-barre";
const fermerVersBarre = () => { try { return localStorage.getItem(FERMER) !== "0"; } catch { return true; } };

/** .exe, au démarrage : transmet le réglage de fermeture à la fenêtre. */
export function appliquerFermeture(barre = fermerVersBarre()) {
  if (!isDesktop) return Promise.resolve();
  return import("@tauri-apps/api/core").then((c) => c.invoke("regler_fermeture", { barre }));
}

/** Réglages propres à cet ordinateur (gardés par Windows ou l'appareil, pas synchronisés) : lancement avec Windows, fermeture. */
export function DemarrageAuto() {
  const [actif, setActif] = useState<boolean | null>(null);
  const [barre, setBarre] = useState(fermerVersBarre);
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
  async function fermeture(v: boolean) {
    setErr("");
    try {
      await appliquerFermeture(v);
      localStorage.setItem(FERMER, v ? "1" : "0");
      setBarre(v);
    } catch { setErr("Impossible de changer ce réglage."); }
  }
  return (
    <section className="card gap-3" aria-label="Appli PC">
      <h3 className="text-base font-semibold">Appli PC <span className="text-xs font-normal text-muted">· cet ordinateur</span></h3>
      <Interrupteur label="Lancer avec Windows" detail="Discrètement, dans la barre système." checked={!!actif} disabled={actif === null} onChange={(v) => void basculer(v)} />
      <Interrupteur label="Fermer la fenêtre la range dans la barre système" detail={barre ? "« Quitter » depuis son icône ferme vraiment l'appli." : "Fermer la fenêtre quitte l'appli (plus de rappels tant qu'elle est fermée)."}
        checked={barre} onChange={(v) => void fermeture(v)} />
      {err && <p role="alert" className="text-sm text-coral">{err}</p>}
      <ul className="list-disc pl-5 text-sm text-muted">
        {raccourci && <li><kbd>{raccourci.split("+").join(" + ")}</kbd>, depuis n'importe quelle appli : ouvre la recherche.</li>}
        {raccourci === null && <li>Raccourci global indisponible : une autre appli utilise déjà Win + Alt + J. La recherche reste dans le menu de l'icône.</li>}
      </ul>
    </section>
  );
}
