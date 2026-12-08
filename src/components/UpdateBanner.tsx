import { useState, type CSSProperties } from "react";
import { isDesktop } from "../core/platform";
import { installerMaj, useMiseAJour, useVerificationAuto } from "../core/miseAJour";
import { usePrefs } from "../core/prefs";

/**
 * Nouvelle version proposée en bas à droite (vérification automatique, désactivable dans Paramètres → Application).
 * .exe : installer et redémarrer ; web : recharger la page.
 */
export function UpdateBanner() {
  const { majAuto } = usePrefs();
  useVerificationAuto(majAuto);
  const maj = useMiseAJour();
  const [masquee, setMasquee] = useState<string | null>(null); // version écartée par « Plus tard »
  const n = maj.nouvelle;
  if (!n || masquee === n.version) return null;
  const installe = maj.statut === "installation";

  return (
    <div role="status" aria-label="Mise à jour disponible"
      style={{ "--accent": "var(--color-lime)" } as CSSProperties}
      className="rise fixed right-5 bottom-5 z-40 w-[min(360px,calc(100vw-2.5rem))] space-y-3 rounded-2xl border border-line bg-panel p-4 shadow-2xl max-md:bottom-24"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold">{isDesktop ? "Mise à jour disponible" : "Nouvelle version en ligne"}</p>
          <p className="text-xs text-muted">{isDesktop ? <>Version <span className="text-[var(--accent)]">{n.version}</span></> : "Recharge pour en profiter."}</p>
        </div>
        {!installe && <button className="btn-ghost btn-sm" onClick={() => setMasquee(n.version)} aria-label="Plus tard">×</button>}
      </div>
      {n.notes && <p className="line-clamp-3 text-xs text-muted">{n.notes}</p>}
      {installe ? <Progression pct={maj.progres ?? 0} /> : (
        <div className="flex gap-2">
          <button className="btn-accent" onClick={() => void installerMaj()}>{isDesktop ? "Installer et redémarrer" : "Recharger"}</button>
          <button className="btn" onClick={() => setMasquee(n.version)}>Plus tard</button>
        </div>
      )}
      {maj.erreur && <p className="text-xs text-coral" role="alert">{maj.erreur}</p>}
    </div>
  );
}

/** Barre de téléchargement (aussi dans Paramètres). */
export function Progression({ pct }: { pct: number }) {
  return (
    <div className="space-y-1">
      <div className="h-1.5 overflow-hidden rounded-full bg-line" role="progressbar" aria-label="Téléchargement de la mise à jour" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-full origin-left bg-[var(--accent)] transition-transform duration-200" style={{ transform: `scaleX(${pct / 100})` }} />
      </div>
      <p className="text-xs text-muted">{pct < 100 ? `Téléchargement… ${pct} %` : "Installation, l'appli va redémarrer…"}</p>
    </div>
  );
}
