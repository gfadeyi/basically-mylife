import { useEffect, useState } from "react";
import { modules } from "../modules/registry";
import { autoriserNotifications, etatNotifications, systemNotify, todayKey, type EtatNotifications } from "../core/platform";
import { heureRappel, setPrefs, usePrefs, type Rappel } from "../core/prefs";
import { modulesActifs, roleEnCache } from "../core/profil";
import { composerResume, resumeDu } from "../core/resume";
import { Interrupteur } from "./Interrupteur";

// Jour des derniers rappels envoyés, propre à cet appareil (chaque appareil autorisé reçoit les siens).
const ENVOYE = "bml:resume-envoye";
// Moment du dernier réglage sur cet appareil (activation ou heure changée).
const DEPUIS = "bml:resume-depuis";
const lire = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
// un réglage changé relance la journée : un rappel activé ou décalé à plus tard part aujourd'hui (DEPUIS évite de rattraper l'heure passée)
const regle = () => { try { localStorage.setItem(DEPUIS, String(Date.now())); localStorage.removeItem(ENVOYE); } catch { /* rien */ } };

/** Texte du résumé du jour, assemblé à partir des modules actifs ; null si rien à signaler. */
export async function resumeDuJour(off: string[] | undefined, jour = todayKey()): Promise<string | null> {
  const lignes = await Promise.all(modulesActifs(modules, off, roleEnCache()).map((m) => m.resume?.(jour).then((l) => (l ? `${m.name} : ${l}` : null)).catch(() => null)));
  return composerResume(lignes);
}

/**
 * Rappels du jour à l'heure choisie (résumé du matin, relances, séance), une fois par jour et par appareil,
 * tant que l'appli est ouverte (ou dans la barre système sur PC).
 */
export function useResumeQuotidien() {
  const p = usePrefs();
  const { resume } = p;
  const heure = heureRappel(p);
  const coupes = (p.modulesOff ?? []).join(","); // valeurs stables : les tableaux changent à chaque lecture des réglages
  const actifs = (p.notifs ?? []).join(",");
  useEffect(() => {
    const off = coupes ? coupes.split(",") : [];
    const rappels = modulesActifs(modules, off, roleEnCache()).flatMap((m) => (m.rappel && actifs.split(",").includes(m.rappel.id) ? [m.rappel] : []));
    if (!resume && !rappels.length) return;
    let enCours = false;
    const verifier = async () => {
      const now = new Date(), jour = todayKey(now);
      if (enCours || !resumeDu(heure, lire(ENVOYE), jour, now, Number(lire(DEPUIS)) || null)) return;
      enCours = true;
      try {
        // non autorisées (encore à la question, bloquées) : pas marqué envoyé, réessayé ensuite
        if ((await etatNotifications().catch(() => "unsupported")) !== "granted") return;
        localStorage.setItem(ENVOYE, jour); // marqué avant l'envoi : deux onglets ne l'envoient pas deux fois
        if (resume) systemNotify("Ta journée", (await resumeDuJour(off, jour)) ?? "Rien de prévu aujourd'hui. Bonne journée !");
        for (const r of rappels) {
          const t = await r.texte(jour).catch(() => null);
          if (t) systemNotify(r.titre, t);
        }
      } catch { /* sans stockage : pas de rappel plutôt qu'un rappel répété */ } finally { enCours = false; }
    };
    void verifier();
    const id = window.setInterval(verifier, 30_000);
    return () => window.clearInterval(id);
  }, [resume, heure, coupes, actifs]);
}

const ETATS: Record<EtatNotifications, string> = {
  granted: "Autorisées sur cet appareil.",
  default: "Pas encore autorisées sur cet appareil.",
  denied: "Bloquées sur cet appareil : réautorise-les dans les réglages du navigateur ou de Windows.",
  unsupported: "Ce navigateur n'affiche pas de notifications.",
};

const RAPPELS: { id: Rappel; label: string; detail: string }[] = [
  { id: "echeances", label: "Échéances", detail: "Rappel de chaque devoir, à l'heure choisie sur le devoir." },
  { id: "relances", label: "Relances", detail: "Candidatures à relancer, à l'heure des rappels." },
  { id: "seances", label: "Séances", detail: "Séance de sport prévue dans ton programme, à l'heure des rappels." },
];

/** Paramètres → Notifications : autorisation, rappels, heure, résumé du matin. */
export function ReglagesNotifications() {
  const p = usePrefs();
  const heure = heureRappel(p);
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
  function activer(on: boolean) {
    if (on) { regle(); if (etat === "default") void autoriser(); }
  }
  return (
    <section className="card gap-4" aria-label="Notifications">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-semibold">Notifications</h3>
        <p className="text-sm text-muted" role="status">{etat ? ETATS[etat] : "…"}</p>
      </div>
      {etat === "default" && <button className="btn-accent self-start" onClick={() => void autoriser()}>Autoriser les notifications</button>}
      <ul className="divide-y divide-line">
        <li className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3 first:pt-0">
          <Interrupteur label="Rappel du matin" detail="Tâches et habitudes du jour, échéances d'aujourd'hui et de demain."
            checked={!!p.resume} onChange={(on) => { void setPrefs((x) => ({ resume: on ? heureRappel(x) : "" })); activer(on); }} />
        </li>
        {RAPPELS.map((r) => (
          <li key={r.id} className="py-3">
            <Interrupteur label={r.label} detail={r.detail} checked={p.notifs.includes(r.id)}
              onChange={(on) => { void setPrefs((x) => ({ notifs: on ? [...new Set([...x.notifs, r.id])] : x.notifs.filter((n) => n !== r.id) })); activer(on); }} />
          </li>
        ))}
        <li className="flex flex-wrap items-center justify-between gap-3 py-3 last:pb-0">
          <label htmlFor="heure-rappel" className="text-sm">Heure des rappels<span className="block text-xs text-muted">Rappel du matin, relances et séances.</span></label>
          <input id="heure-rappel" type="time" className="input w-auto py-1" value={heure}
            onChange={(e) => { const v = e.target.value; if (/^\d{2}:\d{2}$/.test(v)) { regle(); void setPrefs((x) => ({ heure: v, ...(x.resume ? { resume: v } : {}) })); } }} />
        </li>
      </ul>
      <div className="flex flex-wrap items-center gap-2">
        <button className="btn btn-sm" onClick={() => void essayer()}>Voir le résumé maintenant</button>
        <p className="text-xs text-muted">Envoyés une fois par jour, quand l'appli est ouverte (ou dans la barre système sur PC).</p>
      </div>
      {apercu && <pre className="rounded-lg bg-panel-2/60 p-3 font-sans text-sm whitespace-pre-wrap" aria-label="Aperçu du résumé">{apercu}</pre>}
    </section>
  );
}
