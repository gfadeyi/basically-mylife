import { useEffect, useState } from "react";
import { modules } from "../modules/registry";
import { autoriserNotifications, etatNotifications, systemNotify, todayKey, type EtatNotifications } from "../core/platform";
import { setPrefs, usePrefs } from "../core/prefs";
import { modulesActifs, roleEnCache } from "../core/profil";
import { composerResume, resumeDu } from "../core/resume";

// Jour du dernier résumé envoyé, propre à cet appareil (chaque appareil autorisé reçoit le sien).
const ENVOYE = "bml:resume-envoye";
// Moment du dernier réglage sur cet appareil (activation ou heure changée).
const DEPUIS = "bml:resume-depuis";
const lire = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const regle = () => { try { localStorage.setItem(DEPUIS, String(Date.now())); } catch { /* rien */ } };

/** Texte du résumé du jour, assemblé à partir des modules actifs ; null si rien à signaler. */
export async function resumeDuJour(off: string[] | undefined, jour = todayKey()): Promise<string | null> {
  const lignes = await Promise.all(modulesActifs(modules, off, roleEnCache()).map((m) => m.resume?.(jour).then((l) => (l ? `${m.name} : ${l}` : null)).catch(() => null)));
  return composerResume(lignes);
}

/** Envoie le résumé à l'heure choisie, une fois par jour et par appareil, tant que l'appli est ouverte. */
export function useResumeQuotidien() {
  const { resume, modulesOff } = usePrefs();
  const coupes = (modulesOff ?? []).join(","); // valeur stable : le tableau change à chaque lecture des réglages
  useEffect(() => {
    if (!resume) return;
    let enCours = false;
    const verifier = async () => {
      const now = new Date(), jour = todayKey(now);
      if (enCours || !resumeDu(resume, lire(ENVOYE), jour, now, Number(lire(DEPUIS)) || null)) return;
      enCours = true;
      try {
        // non autorisées (encore à la question, bloquées) : pas marqué envoyé, réessayé ensuite
        if ((await etatNotifications().catch(() => "unsupported")) !== "granted") return;
        localStorage.setItem(ENVOYE, jour); // marqué avant l'envoi : deux onglets ne l'envoient pas deux fois
        const texte = await resumeDuJour(coupes ? coupes.split(",") : [], jour);
        systemNotify("Ta journée", texte ?? "Rien de prévu aujourd'hui. Bonne journée !");
      } catch { /* sans stockage : pas de résumé plutôt qu'un résumé répété */ } finally { enCours = false; }
    };
    void verifier();
    const id = window.setInterval(verifier, 30_000);
    return () => window.clearInterval(id);
  }, [resume, coupes]);
}

const ETATS: Record<EtatNotifications, string> = {
  granted: "Autorisées sur cet appareil.",
  default: "Pas encore autorisées sur cet appareil.",
  denied: "Bloquées sur cet appareil : réautorise-les dans les réglages du navigateur ou de Windows.",
  unsupported: "Ce navigateur n'affiche pas de notifications.",
};

/** Réglages : autorisation, essai, heure du résumé du jour. */
export function ReglagesNotifications() {
  const p = usePrefs();
  const [etat, setEtat] = useState<EtatNotifications | null>(null);
  const [apercu, setApercu] = useState<string | null>(null);
  useEffect(() => { void etatNotifications().then(setEtat, () => setEtat("unsupported")); }, []);
  async function autoriser() {
    setEtat(await autoriserNotifications().catch((): EtatNotifications => "unsupported"));
  }
  async function essayer() {
    const t = (await resumeDuJour(p.modulesOff)) ?? "Rien de prévu aujourd'hui. Bonne journée !";
    setApercu(t);
    systemNotify("Ta journée", t);
  }
  return (
    <section className="card gap-3" aria-label="Notifications">
      <h2 className="text-base font-semibold">Notifications</h2>
      <p className="text-sm text-muted" role="status">{etat ? ETATS[etat] : "…"}</p>
      <div className="flex flex-wrap gap-2">
        {etat === "default" && <button className="btn btn-accent" onClick={() => void autoriser()}>Autoriser les notifications</button>}
        <button className="btn" onClick={() => void essayer()}>Voir le résumé maintenant</button>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <label className="flex items-center gap-2">
          <input type="checkbox" className="size-4 accent-[var(--accent)]" checked={!!p.resume}
            onChange={(e) => {
              const on = e.target.checked; // lu tout de suite : setPrefs relit plus tard, quand React a déjà remis la case contrôlée
              if (on) regle();
              void setPrefs(() => ({ resume: on ? "08:00" : "" }));
              if (on && etat === "default") void autoriser();
            }} />
          Résumé du jour à
        </label>
        <input type="time" className="input w-auto py-1" aria-label="Heure du résumé du jour" value={p.resume || "08:00"} disabled={!p.resume}
          onChange={(e) => { const v = e.target.value; if (/^\d{2}:\d{2}$/.test(v)) { regle(); void setPrefs(() => ({ resume: v })); } }} />
      </div>
      <p className="text-xs text-muted">Tâches et habitudes du jour, échéances d'aujourd'hui et de demain. Envoyé une fois par jour, quand l'appli est ouverte (ou dans la barre système sur PC).</p>
      {apercu && <pre className="whitespace-pre-wrap rounded-lg bg-panel-2/60 p-3 font-sans text-sm" aria-label="Aperçu du résumé">{apercu}</pre>}
    </section>
  );
}
