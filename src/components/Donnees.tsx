import { useEffect, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { modules } from "../modules/registry";
import { downloadBackup, importBackup } from "../core/sync";
import { JOURS_CORBEILLE, joursRestants, libelle } from "../core/corbeille";
import { elementsCorbeille, fusionner, purger, mesSauvegardes, restaurer, sauvegarder, telecharger } from "../core/donnees";
import { lireJournal, texteJournal, viderJournal } from "../core/erreurs";

const MODULE_DE: Record<string, string> = Object.fromEntries([
  ["hub_settings", "Réglages"],
  ...modules.flatMap((m) => Object.keys(m.tables).map((t) => [t, m.name])),
]);
const date = (t: number) => new Date(t).toLocaleString("fr-FR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
const taille = (n: number) => (n > 1e6 ? `${(n / 1e6).toFixed(1)} Mo` : `${Math.max(1, Math.round(n / 1e3))} ko`);

/** Page Données (#/donnees) : corbeille, sauvegardes automatiques, export et import. */
export function Donnees() {
  const [msg, setMsg] = useState("");
  const [tick, setTick] = useState(0); // relit la corbeille après une action
  const corbeille = useLiveQuery(() => elementsCorbeille(), [tick]);
  const liste = useLiveQuery(() => mesSauvegardes(), []);
  const file = useRef<HTMLInputElement>(null);
  const action = async (f: () => Promise<unknown>, ok: string) => {
    try { await f(); if (ok) setMsg(ok); } catch (e) {
      setMsg(e instanceof SyntaxError || (e instanceof Error && e.message === "Fichier non reconnu") ? "Ce fichier n'est pas un export de Basically myLife." : "L'opération a échoué. Réessaie, ou exporte tes données par précaution.");
    }
    setTick((x) => x + 1);
  };

  const groupes = new Map<string, NonNullable<typeof corbeille>>();
  for (const e of corbeille ?? []) {
    const m = MODULE_DE[e.table] ?? e.table;
    groupes.set(m, [...(groupes.get(m) ?? []), e]);
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
      {msg && <p role="status" className="card py-3 text-sm">{msg}</p>}

      <section className="card gap-4" aria-label="Corbeille">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold">Corbeille</h2>
          {!!corbeille?.length && (
            <button className="btn-ghost btn-sm hover:text-coral" onClick={() => {
              if (confirm(`Vider la corbeille ? ${corbeille.length} élément(s) seront supprimés définitivement.`))
                void action(() => Promise.all(corbeille.map((e) => purger(e.table, e.rec.id))), "Corbeille vidée.");
            }}>Vider la corbeille</button>
          )}
        </div>
        <p className="text-sm text-muted">Tout ce que tu supprimes reste ici {JOURS_CORBEILLE} jours, puis disparaît pour de bon.</p>
        {[...groupes].map(([m, items]) => (
          <div key={m} className="flex flex-col gap-1">
            <h3 className="text-sm font-semibold">{m}</h3>
            <ul className="flex flex-col gap-0.5">
              {items.map(({ table, rec }) => (
                <li key={`${table}:${rec.id}`} className="flex items-center gap-3 rounded-lg px-2 py-1.5 text-sm hover:bg-panel-2">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{libelle(rec)}</span>
                    <span className="block text-xs text-muted">encore {joursRestants(rec, Date.now())} j</span>
                  </span>
                  <button className="btn btn-sm" onClick={() => action(() => restaurer(table, rec.id), `« ${libelle(rec)} » restauré.`)} aria-label={`Restaurer ${libelle(rec)}`}>Restaurer</button>
                  <button className="btn-ghost btn-sm hover:text-coral" onClick={() => action(() => purger(table, rec.id), "Supprimé définitivement.")} aria-label={`Supprimer définitivement ${libelle(rec)}`}>×</button>
                </li>
              ))}
            </ul>
          </div>
        ))}
        {corbeille && !corbeille.length && <p className="text-sm text-muted">La corbeille est vide.</p>}
      </section>

      <section className="card gap-4" aria-label="Sauvegardes automatiques">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold">Sauvegardes automatiques</h2>
          <button className="btn btn-sm" onClick={() => action(async () => setMsg((await sauvegarder()) ? "Sauvegarde faite." : "Rien à sauvegarder pour l'instant : ajoute d'abord des données."), "")}>Sauvegarder maintenant</button>
        </div>
        <p className="text-sm text-muted">Une copie de toutes tes données est prise chaque jour sur cet appareil ; les 7 dernières sont gardées. « Récupérer » remet ce qui manque sans rien écraser de plus récent.</p>
        <ul className="flex flex-col gap-0.5">
          {(liste ?? []).map((s) => (
            <li key={s.day} className="flex flex-wrap items-center gap-3 rounded-lg px-2 py-1.5 text-sm hover:bg-panel-2">
              <span className="flex-1">{date(s.at)}</span>
              <span className="text-xs text-muted">{s.rows} éléments · {taille(s.size)}</span>
              <button className="btn btn-sm" onClick={() => action(async () => setMsg(`${await fusionner(s)} élément(s) récupéré(s).`), "")}>Récupérer</button>
              <button className="btn-ghost btn-sm" onClick={() => telecharger(s)}>Télécharger</button>
            </li>
          ))}
          {liste && !liste.length && <li className="text-sm text-muted">Aucune sauvegarde pour l'instant : la première est prise quelques secondes après l'ouverture.</li>}
        </ul>
      </section>

      <JournalErreurs />

      <section className="card gap-4" aria-label="Export et import">
        <h2 className="text-base font-semibold">Export et import</h2>
        <p className="text-sm text-muted">Un fichier JSON avec toutes tes données, à garder où tu veux. L'import fusionne sans doublons : la version la plus récente de chaque élément gagne.</p>
        <div className="flex flex-wrap gap-2">
          <button className="btn" onClick={() => action(downloadBackup, "Export téléchargé.")}>Exporter mes données</button>
          <button className="btn" onClick={() => file.current?.click()}>Importer un fichier</button>
          <input ref={file} type="file" accept="application/json,.json" hidden aria-label="Fichier à importer" onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) void action(async () => setMsg(`${await importBackup(f)} élément(s) importé(s).`), "");
          }} />
        </div>
      </section>
    </div>
  );
}

declare const __BUILD_ID__: string;

/** Journal des erreurs de cet appareil : lisible, copiable pour signaler un problème, effaçable. */
function JournalErreurs() {
  const [j, setJ] = useState(lireJournal);
  const [copie, setCopie] = useState("");
  useEffect(() => {
    const maj = () => setJ(lireJournal());
    window.addEventListener("bml:erreur", maj);
    return () => window.removeEventListener("bml:erreur", maj);
  }, []);
  async function copier() {
    try { await navigator.clipboard.writeText(texteJournal(j, __BUILD_ID__)); setCopie("Journal copié."); }
    catch { setCopie("Copie impossible : sélectionne le texte à la main."); }
  }
  return (
    <section className="card gap-3" aria-label="Journal des erreurs">
      <h2 className="text-base font-semibold">Journal des erreurs</h2>
      <p className="text-sm text-muted">Les erreurs de l'appli sur cet appareil (30 au plus). Gardé ici uniquement, jamais envoyé : copie-le si tu veux signaler un problème.</p>
      {j.length ? (
        <>
          <ul className="flex max-h-60 flex-col gap-2 overflow-auto text-sm">
            {j.map((e) => (
              <li key={`${e.at}-${e.message}`} className="rounded-lg bg-panel-2/60 p-2">
                <span className="text-xs text-muted">{new Date(e.at).toLocaleString("fr-FR")} · {e.zone} · {e.route}</span>
                <span className="block break-words font-mono text-xs">{e.message}</span>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-2">
            <button className="btn" onClick={() => void copier()}>Copier le journal</button>
            <button className="btn" onClick={() => { viderJournal(); setJ([]); setCopie(""); }}>Vider le journal</button>
          </div>
          {copie && <p className="text-sm text-muted" role="status">{copie}</p>}
        </>
      ) : <p className="text-sm text-muted">Aucune erreur enregistrée.</p>}
    </section>
  );
}

