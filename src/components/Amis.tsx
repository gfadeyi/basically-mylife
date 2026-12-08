import { useState, type FormEvent } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import type { Session } from "@supabase/supabase-js";
import { setPrefs, usePrefs } from "../core/prefs";
import { accepterAmi, creerDefi, demanderAmi, finirDefi, mesStats, publier, retirerLien, retirerPartage, useSocial, type Defi, type Personne } from "../core/social";
import { classement, METRIQUES, type Metrique } from "../core/stats";

type Message = { ok: boolean; t: string } | null;

/** Page Amis (#/amis) : code ami, demandes, partage des totaux de la semaine et classement entre amis. */
export function Amis({ session, nom }: { session: Session | null; nom: string }) {
  const uid = session?.user.id;
  if (!uid) return <p className="card max-w-xl text-sm">Connecte-toi (« Cloud » en haut de page) pour ajouter des amis et comparer vos semaines.</p>;
  return <Contenu uid={uid} nom={nom} />;
}

function Contenu({ uid, nom }: { uid: string; nom: string }) {
  const { social, erreur, recharger } = useSocial(uid);
  const p = usePrefs();
  const moi = useLiveQuery(() => mesStats(), []);
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState<Message>(null);
  const [metrique, setMetrique] = useState<Metrique>("seances");
  const [occupe, setOccupe] = useState(false);

  const action = async (f: () => Promise<boolean | Message>, ok: string) => {
    setOccupe(true);
    try {
      const r = await f();
      setMsg(typeof r === "boolean" ? (r ? { ok: true, t: ok } : { ok: false, t: "Action impossible : vérifie la connexion." }) : r);
      await recharger();
    } finally { setOccupe(false); }
  };
  function ajouter(e: FormEvent) {
    e.preventDefault();
    const c = code;
    void action(async () => { const r = await demanderAmi(c); if (r.ok) setCode(""); return r; }, "");
  }
  async function partager(on: boolean) {
    if (on) {
      await setPrefs(() => ({ partage: true }));
      try { await publier(uid); setMsg(null); }
      catch { setMsg({ ok: false, t: "Partage activé, mais l'envoi a échoué : il sera retenté à ta prochaine modification." }); }
      await recharger();
      return;
    }
    await setPrefs(() => ({ partage: false })); // d'abord : coupe la publication automatique
    const efface = await retirerPartage(uid);
    setMsg(efface ? { ok: true, t: "Partage arrêté : tes totaux ont été effacés du serveur." } : { ok: false, t: "Partage arrêté, mais l'effacement a échoué : réessaie une fois connecté." });
    await recharger();
  }
  async function copier() {
    try { await navigator.clipboard.writeText(social!.code); setMsg({ ok: true, t: "Code ami copié." }); }
    catch { setMsg({ ok: false, t: "Copie impossible : recopie le code à la main." }); }
  }

  if (erreur && !social) return <p className="card max-w-xl text-sm" role="alert">{erreur}</p>;
  if (!social) return <p className="card max-w-xl text-sm text-muted">Chargement…</p>;
  const alerte = erreur && <p className="card text-sm text-coral lg:col-span-2" role="alert">{erreur} Les listes affichées peuvent dater.</p>;

  const dansLeClassement = [
    ...(p.partage && moi ? [{ id: uid, nom: `${nom || "Toi"} (toi)`, stats: moi }] : []),
    ...social.amis.flatMap((a) => { const s = social.partages.find((x) => x.id === a.id); return s ? [{ ...a, stats: s.stats }] : []; }),
  ];
  const silencieux = social.amis.filter((a) => !social.partages.some((x) => x.id === a.id)).length;
  const m = METRIQUES.find((x) => x.id === metrique)!;
  const ligne = (a: Personne, boutons: [string, () => Promise<boolean>, string][]) => (
    <li key={a.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
      <span className="flex-1 truncate">{a.nom}</span>
      {boutons.map(([label, f, ok]) => (
        <button key={label} className="btn btn-sm" disabled={occupe} aria-label={`${label} : ${a.nom}`} onClick={() => void action(f, ok)}>{label}</button>
      ))}
    </li>
  );

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {alerte}
      <section className="card gap-3" aria-label="Ajouter un ami">
        <h2 className="text-base font-semibold">Ajouter un ami</h2>
        <p className="text-sm">Ton code ami : <code className="font-semibold tracking-wider">{social.code}</code>
          <button className="btn btn-sm ml-2" onClick={() => void copier()}>Copier</button></p>
        <p className="text-xs text-muted">Donne-le à quelqu'un qui a un compte : il t'envoie une demande, tu l'acceptes. Ton e-mail n'est jamais montré.</p>
        <form onSubmit={ajouter} className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1"><span className="label">Code ami de la personne</span>
            <input className="input w-44 uppercase" value={code} onChange={(e) => setCode(e.target.value)} maxLength={14} required autoComplete="off" /></label>
          <button className="btn-accent" disabled={occupe}>Envoyer la demande</button>
        </form>
        {msg && <p className={`text-sm ${msg.ok ? "text-lime" : "text-coral"}`} role={msg.ok ? "status" : "alert"}>{msg.t}</p>}
      </section>

      <section className="card gap-2" aria-label="Mes amis">
        <h2 className="text-base font-semibold">Mes amis ({social.amis.length})</h2>
        {social.recues.length > 0 && <>
          <h3 className="label mt-1">Demandes reçues</h3>
          <ul className="divide-y divide-line">{social.recues.map((a) => ligne(a, [["Accepter", () => accepterAmi(a.id, uid), `${a.nom} est maintenant ton ami.`], ["Refuser", () => retirerLien(a.id, uid), "Demande refusée."]]))}</ul>
        </>}
        {social.envoyees.length > 0 && <>
          <h3 className="label mt-1">En attente de réponse</h3>
          <ul className="divide-y divide-line">{social.envoyees.map((a) => ligne(a, [["Annuler", () => retirerLien(a.id, uid), "Demande annulée."]]))}</ul>
        </>}
        {(social.recues.length > 0 || social.envoyees.length > 0) && social.amis.length > 0 && <h3 className="label mt-1">Amis</h3>}
        {social.amis.length ? <ul className="divide-y divide-line">{social.amis.map((a) => ligne(a, [["Retirer", () => retirerLien(a.id, uid), `${a.nom} n'est plus ton ami.`]]))}</ul>
          : <p className="text-sm text-muted">Pas encore d'ami : échange vos codes ami.</p>}
      </section>

      <section className="card gap-3 lg:col-span-2" aria-label="Classement de la semaine">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold">Classement de la semaine</h2>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Classer par">
            {METRIQUES.map((x) => (
              <label key={x.id} className={`chip cursor-pointer has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[var(--accent)] ${metrique === x.id ? "chip-on" : ""}`}>
                <input type="radio" name="metrique" className="sr-only" checked={metrique === x.id} onChange={() => setMetrique(x.id)} />{x.label}
              </label>
            ))}
          </div>
        </header>
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" className="mt-0.5 size-4 accent-[var(--accent)]" checked={p.partage} onChange={(e) => { const v = e.target.checked; void partager(v); }} />
          <span>Partager mes totaux de la semaine avec mes amis
            <span className="block text-xs text-muted">Uniquement 4 nombres (séances, minutes d'étude, tâches faites, habitudes cochées), jamais le détail. Décocher efface ce qui a été partagé.</span></span>
        </label>
        {moi && <p className="text-xs text-muted">Cette semaine chez toi : {METRIQUES.map((x) => `${x.label.toLowerCase()} ${moi[x.id]}`).join(", ")}.</p>}
        {dansLeClassement.length ? (
          <ol className="divide-y divide-line" aria-label={`Classement : ${m.label}`}>
            {classement(dansLeClassement, metrique).map((x) => (
              <li key={x.id} className={`flex items-center gap-3 py-2 text-sm ${x.id === uid ? "font-semibold" : ""}`}>
                <span className="w-8 text-muted">{x.rang}<sup>{x.rang === 1 ? "er" : "e"}</sup></span>
                <span className="flex-1 truncate">{x.nom}</span>
                <span>{x.valeur} {m.unite}{x.valeur > 1 && m.unite !== "min" && m.unite !== "fois" ? "s" : ""}</span>
              </li>
            ))}
          </ol>
        ) : <p className="text-sm text-muted">Personne ne partage encore cette semaine.</p>}
        {silencieux > 0 && <p className="text-xs text-muted">{silencieux} ami(s) ne partage(nt) pas ses totaux.</p>}
      </section>

      <Defis uid={uid} defis={social.defis} amis={social.amis} partage={p.partage}
        lancer={(f, ok) => action(f, ok)} occupe={occupe} />
    </div>
  );
}

const unites = (n: number, m: Metrique) => { const u = METRIQUES.find((x) => x.id === m)!.unite; return `${n} ${u}${n > 1 && u !== "min" && u !== "fois" ? "s" : ""}`; };

/** Défis de la semaine : une mesure, un objectif, des amis. La progression vient des totaux partagés. */
function Defis({ uid, defis, amis, partage, lancer, occupe }: {
  uid: string; defis: Defi[]; amis: Personne[]; partage: boolean; occupe: boolean;
  lancer: (f: () => Promise<boolean>, ok: string) => Promise<void>;
}) {
  const [metrique, setMetrique] = useState<Metrique>("seances");
  const [saisie, setSaisie] = useState("3"); // texte : le champ peut être vidé pendant la saisie
  const objectif = Math.min(100000, Math.max(1, Math.round(Number(saisie)) || 1));
  const [titre, setTitre] = useState("");
  const [choisis, setChoisis] = useState<string[]>([]);
  function creer(e: FormEvent) {
    e.preventDefault();
    const d = { titre: titre.trim() || `${unites(objectif, metrique)} cette semaine`, metrique, objectif, amis: choisis.filter((c) => amis.some((a) => a.id === c)) };
    void lancer(async () => { const ok = await creerDefi(uid, d); if (ok) { setTitre(""); setChoisis([]); } return ok; }, "Défi lancé.");
  }
  return (
    <section className="card gap-3 lg:col-span-2" aria-label="Défis de la semaine">
      <h2 className="text-base font-semibold">Défis de la semaine</h2>
      {!partage && <p className="text-xs text-muted">Active le partage de tes totaux pour que ta progression compte dans les défis.</p>}
      {defis.length === 0 && <p className="text-sm text-muted">Aucun défi en cours cette semaine.</p>}
      <ul className="grid gap-3 md:grid-cols-2">
        {defis.map((d) => (
          <li key={d.id} className="rounded-lg border border-line p-3">
            <div className="flex items-start gap-2">
              <div className="flex-1"><p className="font-semibold">{d.titre}</p>
                <p className="text-xs text-muted">{METRIQUES.find((x) => x.id === d.metrique)!.label} : objectif {unites(d.objectif, d.metrique)}</p></div>
              <button className="btn btn-sm" disabled={occupe} onClick={() => void lancer(() => finirDefi(d, uid), d.createur === uid ? "Défi supprimé." : "Tu as quitté le défi.")}
                aria-label={`${d.createur === uid ? "Supprimer" : "Quitter"} le défi ${d.titre}`}>{d.createur === uid ? "Supprimer" : "Quitter"}</button>
            </div>
            <ul className="mt-2 flex flex-col gap-2">
              {d.participants.map((x) => (
                <li key={x.id} className="text-sm">
                  <span className="flex justify-between gap-2"><span className="truncate">{x.nom}{x.id === uid ? " (toi)" : ""}</span>
                    <span className="text-muted">{x.valeur === null ? "ne partage pas" : `${unites(x.valeur, d.metrique)}${x.valeur >= d.objectif ? " · réussi ✓" : ""}`}</span></span>
                  {x.valeur !== null && <progress className="h-1.5 w-full appearance-none overflow-hidden rounded-full bg-panel-2 [&::-webkit-progress-bar]:bg-panel-2 [&::-webkit-progress-value]:bg-[var(--accent)] [&::-moz-progress-bar]:bg-[var(--accent)]" max={d.objectif} value={Math.min(x.valeur, d.objectif)} aria-label={`Progression de ${x.nom}`} />}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
      {amis.length > 0 ? (
        <form onSubmit={creer} className="flex flex-col gap-3 border-t border-line pt-3" aria-label="Nouveau défi">
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1"><span className="label">Mesure</span>
              <select className="input" value={metrique} onChange={(e) => setMetrique(e.target.value as Metrique)}>
                {METRIQUES.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
              </select></label>
            <label className="flex flex-col gap-1"><span className="label">Objectif</span>
              <input className="input w-24" type="number" min={1} max={100000} required value={saisie} onChange={(e) => setSaisie(e.target.value)} /></label>
            <label className="flex flex-1 flex-col gap-1"><span className="label">Nom du défi (facultatif)</span>
              <input className="input" maxLength={60} value={titre} onChange={(e) => setTitre(e.target.value)} placeholder={`${unites(objectif, metrique)} cette semaine`} /></label>
          </div>
          <fieldset className="flex flex-wrap gap-2"><legend className="label mb-1">Avec</legend>
            {amis.map((a) => {
              const on = choisis.includes(a.id);
              return (
                <label key={a.id} className={`chip cursor-pointer has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[var(--accent)] ${on ? "chip-on" : ""}`}>
                  <input type="checkbox" className="sr-only" checked={on} onChange={(e) => { const v = e.target.checked; setChoisis((c) => (v ? [...c, a.id] : c.filter((i) => i !== a.id))); }} />{a.nom}
                </label>
              );
            })}
          </fieldset>
          <div><button className="btn-accent" disabled={occupe || choisis.length === 0}>Lancer le défi</button></div>
        </form>
      ) : <p className="text-sm text-muted">Ajoute un ami pour lancer un défi.</p>}
    </section>
  );
}

