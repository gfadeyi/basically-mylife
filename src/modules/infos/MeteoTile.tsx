import { useEffect, useState, type FormEvent } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { save, table } from "../../core/db";
import { todayKey } from "../../core/platform";
import { decrire, ilYa, lireLieux, lirePrevision, perimee, urlPrevision, urlRecherche, type Lieu, type Prevision } from "./meteo";

/** Lieu choisi : un seul enregistrement (id « meteo »), synchronisé comme le reste. */
const useLieu = () => useLiveQuery(async () => {
  const r = await table<Lieu>("infos_lieux").get("meteo");
  return r && !r.deleted ? r : null;
}, []);

// Dernière prévision gardée sur l'appareil : affichée tout de suite, et hors ligne.
const CACHE = "infos.meteo";
const lireCache = (l: Lieu): Prevision | null => {
  try {
    const c = JSON.parse(localStorage.getItem(CACHE) ?? "null") as { lat: number; lon: number; p: Prevision } | null;
    return c && c.lat === l.latitude && c.lon === l.longitude ? c.p : null;
  } catch { return null; }
};
const ecrireCache = (l: Lieu, p: Prevision) => { try { localStorage.setItem(CACHE, JSON.stringify({ lat: l.latitude, lon: l.longitude, p })); } catch { /* sans cache */ } };

function Choix({ onDone, annulable }: { onDone: () => void; annulable: boolean }) {
  const [q, setQ] = useState("");
  const [res, setRes] = useState<Lieu[] | null>(null);
  const [err, setErr] = useState("");
  async function chercher(e: FormEvent) {
    e.preventDefault();
    if (q.trim().length < 2) return;
    setErr(""); setRes(null);
    try {
      const r = await fetch(urlRecherche(q));
      if (!r.ok) throw new Error();
      const l = lireLieux(await r.json());
      setRes(l);
      if (!l.length) setErr("Aucune ville trouvée. Vérifie l'orthographe.");
    } catch { setErr("Recherche impossible : vérifie ta connexion."); }
  }
  return (
    <div className="flex flex-col gap-2">
      <form onSubmit={chercher} className="flex gap-2" role="search" aria-label="Choisir la ville de la météo">
        <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ta ville" aria-label="Ville" />
        <button className="btn shrink-0">Chercher</button>
      </form>
      {err && <p role="alert" className="text-sm text-coral">{err}</p>}
      {res && res.length > 0 && (
        <ul className="flex flex-col gap-0.5" aria-label="Villes trouvées">
          {res.map((l) => (
            <li key={`${l.latitude},${l.longitude}`}>
              <button className="w-full rounded-lg px-2 py-1.5 text-left text-sm hover:bg-panel-2" onClick={async () => { await save<Lieu>("infos_lieux", { id: "meteo", ...l }); onDone(); }}>
                {l.name}<span className="text-muted">{[l.admin, l.country].filter(Boolean).map((x) => `, ${x}`).join("")}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {annulable && <button className="btn-ghost btn-sm self-start" onClick={onDone}>Annuler</button>}
    </div>
  );
}

/** Tuile météo : maintenant + 5 jours, ville choisie par l'utilisateur, rafraîchie toutes les 30 minutes. */
export function MeteoTile() {
  const lieu = useLieu();
  const [p, setP] = useState<Prevision | null>(null);
  const [err, setErr] = useState("");
  const [changer, setChanger] = useState(false);
  const [now, setNow] = useState(Date.now());

  // dépend des coordonnées seulement : une autre écriture dans infos_lieux ne relance rien
  const lat = lieu?.latitude, lon = lieu?.longitude;
  useEffect(() => {
    if (lat == null || lon == null) return;
    const lieu = { latitude: lat, longitude: lon } as Lieu;
    let stop = false;
    const cache = lireCache(lieu);
    setP(cache); setErr("");
    const charger = async () => {
      if (!navigator.onLine) { if (!lireCache(lieu)) setErr("Hors ligne : météo indisponible."); return; }
      try {
        const r = await fetch(urlPrevision(lieu));
        if (!r.ok) throw new Error();
        const np = lirePrevision(await r.json());
        if (stop) return;
        setP(np); setErr(""); ecrireCache(lieu, np);
      } catch { if (!stop) setErr("Météo indisponible pour le moment."); }
    };
    // rafraîchie seulement si périmée et si l'appli est visible (rien en arrière-plan)
    const siBesoin = () => {
      setNow(Date.now());
      if (document.visibilityState === "visible" && perimee(lireCache(lieu), Date.now())) void charger();
    };
    siBesoin();
    const id = window.setInterval(siBesoin, 60_000);
    window.addEventListener("online", siBesoin);
    document.addEventListener("visibilitychange", siBesoin);
    return () => { stop = true; window.clearInterval(id); window.removeEventListener("online", siBesoin); document.removeEventListener("visibilitychange", siBesoin); };
  }, [lat, lon]);

  if (lieu === undefined) return null;
  if (!lieu || changer) return (
    <div className="flex flex-col gap-2">
      {!lieu && <p className="text-sm text-muted">Choisis ta ville pour voir la météo.</p>}
      <Choix onDone={() => setChanger(false)} annulable={!!lieu} />
    </div>
  );

  const d = p ? decrire(p.code) : null;
  const jours = p ? p.jours.filter((j) => j.date >= todayKey()) : []; // une prévision en cache d'hier ne montre pas hier comme « Auj. »
  const ancienne = !!p && p.jours[0]?.date < todayKey();
  return (
    <div className="flex flex-col gap-3">
      {p && d ? (
        <>
          <div className="flex items-center gap-3">
            <span className="text-4xl" aria-hidden="true">{d.emoji}</span>
            <div>
              <p className="text-3xl font-semibold tabular-nums">{p.temp}°{ancienne && <span className="ml-2 text-xs font-normal text-muted">(relevé ancien)</span>}</p>
              <p className="text-sm text-muted">{d.label}{p.ressenti != null && p.ressenti !== p.temp ? ` · ressenti ${p.ressenti}°` : ""} · vent {p.vent} km/h</p>
            </div>
          </div>
          <ul className="grid grid-cols-5 gap-1 text-center text-xs" aria-label={`Prévisions sur ${jours.length} jours`}>
            {jours.map((j) => {
              const x = decrire(j.code);
              const nom = j.date === todayKey() ? "Auj." : new Date(`${j.date}T12:00:00`).toLocaleDateString("fr-FR", { weekday: "short" });
              return (
                <li key={j.date} className="flex flex-col items-center gap-0.5 rounded-lg bg-panel-2/60 py-1.5"
                  aria-label={`${new Date(`${j.date}T12:00:00`).toLocaleDateString("fr-FR", { weekday: "long" })} : ${x.label}, ${j.min}° à ${j.max}°${j.pluie != null ? `, pluie ${j.pluie} %` : ""}`}>
                  <span className="capitalize text-muted">{nom}</span>
                  <span aria-hidden="true" className="text-base">{x.emoji}</span>
                  <span className="tabular-nums">{j.max}° <span className="text-muted">{j.min}°</span></span>
                  {j.pluie != null && j.pluie >= 30 && <span className="text-sky">{j.pluie} %</span>}
                </li>
              );
            })}
          </ul>
        </>
      ) : !err && <p className="text-sm text-muted">Chargement…</p>}
      {err && <p className="text-sm text-coral">{err}</p>}
      <div className="flex items-center justify-between text-xs text-muted">
        <span>{lieu.name}{p ? ` · ${ilYa(p.at, now)}` : ""}</span>
        <button className="hover:text-text" onClick={() => setChanger(true)}>Changer de ville</button>
      </div>
      <p className="text-[10px] text-muted">Données <a className="underline" href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a></p>
    </div>
  );
}
