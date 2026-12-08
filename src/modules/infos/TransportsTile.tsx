import { useEffect, useState, type FormEvent } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { remove, save, table } from "../../core/db";
import { httpFetch, isDesktop } from "../../core/platform";
import { lirePassages, reference, STATUTS, urlPassages, type Passage } from "./transports";

/** Arrêt suivi : nom donné par l'utilisateur et référence PRIM (synchronisés ; ce ne sont pas des secrets). */
interface Arret { name: string; ref: string }
/** La clé PRIM est personnelle : gardée sur cet appareil seulement, jamais synchronisée ni envoyée ailleurs que chez PRIM. */
export const CLE = "infos.prim.cle";
export const lireCle = () => { try { return localStorage.getItem(CLE) ?? ""; } catch { return ""; } };

const useArret = () => useLiveQuery(async () => {
  const r = await table<Arret>("infos_lieux").get("arret");
  return r && !r.deleted ? r : null;
}, []);

function Reglage({ arret, onDone, annulable }: { arret: Arret | null; onDone: () => void; annulable: boolean }) {
  const [name, setName] = useState(arret?.name ?? "");
  const [saisie, setSaisie] = useState(arret?.ref ?? "");
  const [cle, setCle] = useState(lireCle);
  const [err, setErr] = useState("");
  async function submit(e: FormEvent) {
    e.preventDefault();
    const ref = reference(saisie);
    if (!ref) { setErr("Numéro d'arrêt illisible : colle le numéro de la zone d'arrêt (ex. 473921)."); return; }
    if (!cle.trim()) { setErr("Ajoute ta clé PRIM."); return; }
    try { localStorage.setItem(CLE, cle.trim()); } catch { setErr("Impossible d'enregistrer la clé sur cet appareil."); return; }
    await save<Arret>("infos_lieux", { id: "arret", name: name.trim() || "Mon arrêt", ref });
    onDone();
  }
  return (
    <form onSubmit={submit} className="flex flex-col gap-2" aria-label="Réglage des transports">
      <label className="label">Nom de l'arrêt (pour toi)<input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="ex. Gare près de chez moi" /></label>
      <label className="label">Numéro de la zone d'arrêt
        <input className="input" value={saisie} onChange={(e) => { setSaisie(e.target.value); setErr(""); }} placeholder="ex. 473921" inputMode="numeric" />
      </label>
      <p className="text-xs text-muted">
        Trouve-le dans le <a className="underline" href="https://data.iledefrance-mobilites.fr/explore/dataset/zones-d-arrets/table/" target="_blank" rel="noreferrer">référentiel des zones d'arrêts</a> (colonne identifiant).
      </p>
      <label className="label">Clé API PRIM
        <input className="input" type="password" autoComplete="off" value={cle} onChange={(e) => { setCle(e.target.value); setErr(""); }} />
      </label>
      <p className="text-xs text-muted">
        Clé gratuite sur <a className="underline" href="https://prim.iledefrance-mobilites.fr/" target="_blank" rel="noreferrer">prim.iledefrance-mobilites.fr</a>. Elle reste sur cet appareil : elle n'est ni synchronisée, ni exportée.
      </p>
      {err && <p role="alert" className="text-sm text-coral">{err}</p>}
      <div className="flex gap-2">
        <button className="btn btn-accent">Enregistrer</button>
        {annulable && <button type="button" className="btn-ghost" onClick={onDone}>Annuler</button>}
        {arret && <button type="button" className="btn-ghost ml-auto hover:text-coral" onClick={() => { try { localStorage.removeItem(CLE); } catch { /* rien */ } void remove("infos_lieux", "arret"); onDone(); }}>Retirer</button>}
      </div>
    </form>
  );
}

/** Tuile transports : prochains passages à l'arrêt choisi, rafraîchis toutes les minutes. */
export function TransportsTile() {
  const arret = useArret();
  const [regler, setRegler] = useState(false);
  const [passages, setPassages] = useState<Passage[] | null>(null);
  const [err, setErr] = useState("");
  const cle = lireCle();
  const ref = arret?.ref; // dépend de la référence seulement : une autre écriture dans infos_lieux ne relance pas d'appel

  useEffect(() => {
    if (!ref || !cle || regler) return;
    let stop = false;
    setPassages(null); setErr(""); // jamais les passages d'un autre arrêt ou d'une autre clé
    const charger = async () => {
      if (document.visibilityState !== "visible") return; // pas d'appel (ni de quota PRIM consommé) appli cachée
      if (!navigator.onLine) { setPassages(null); setErr("Hors ligne : passages indisponibles."); return; }
      try {
        const r = await httpFetch(urlPassages(ref), { headers: { apikey: cle, Accept: "application/json" } });
        if (r.status === 401 || r.status === 403) throw new Error("cle");
        if (!r.ok) throw new Error("http");
        const p = lirePassages(await r.json());
        if (!stop) { setPassages(p); setErr(""); }
      } catch (e) {
        if (stop) return;
        setPassages(null);
        setErr(e instanceof Error && e.message === "cle" ? "Clé PRIM refusée : vérifie-la dans le réglage."
          : isDesktop ? "Passages indisponibles pour le moment." : "Passages indisponibles. Si cela persiste dans le navigateur, utilise l'appli PC (le site PRIM peut refuser les appels venant d'une page web).");
      }
    };
    void charger();
    const id = window.setInterval(charger, 60_000);
    document.addEventListener("visibilitychange", charger);
    return () => { stop = true; window.clearInterval(id); document.removeEventListener("visibilitychange", charger); };
  }, [ref, cle, regler]);

  if (arret === undefined) return null;
  if (!arret || !cle || regler) return (
    <div className="flex flex-col gap-2">
      {!regler && <p className="text-sm text-muted">{arret ? "Ajoute ta clé PRIM sur cet appareil pour voir les passages." : "Choisis un arrêt pour voir les prochains passages."}</p>}
      <Reglage arret={arret} onDone={() => setRegler(false)} annulable={regler} />
    </div>
  );

  return (
    <div className="flex flex-col gap-2">
      <ul className="flex flex-col gap-1" aria-label={`Prochains passages à ${arret.name}`}>
        {(passages ?? []).map((p, i) => (
          <li key={i} className="flex items-center gap-3 text-sm">
            <span className="badge min-w-10 justify-center">{p.ligne}</span>
            <span className="min-w-0 flex-1 truncate">{p.destination}{p.statut && <span className="ml-1 text-coral">({STATUTS[p.statut] ?? p.statut})</span>}</span>
            <span className="shrink-0 tabular-nums" title={p.heure}>{p.minutes === 0 ? "à quai" : `${p.minutes} min`}</span>
          </li>
        ))}
        {passages && !passages.length && <li className="text-sm text-muted">Aucun passage annoncé.</li>}
        {!passages && !err && <li className="text-sm text-muted">Chargement…</li>}
      </ul>
      {err && <p className="text-sm text-coral">{err}</p>}
      <div className="flex items-center justify-between text-xs text-muted">
        <span>{arret.name}</span>
        <button className="hover:text-text" onClick={() => setRegler(true)}>Régler</button>
      </div>
      <p className="text-[10px] text-muted">Données Île-de-France Mobilités (PRIM)</p>
    </div>
  );
}
