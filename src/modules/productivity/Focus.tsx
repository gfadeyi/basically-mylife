import { useEffect, useRef, useState } from "react";
import { systemNotify, todayKey } from "../../core/platform";
import { basculer, useTodos } from "./TachesTab";
import { trier } from "./taches";

/** Séance de focus en cours, gardée sur l'appareil : un rechargement ne l'interrompt pas. */
interface Seance { endAt: number; minutes: number; task?: string; text?: string; notified?: boolean }
const KEY = "prod.focus";
const lire = (): Seance | null => { try { return JSON.parse(localStorage.getItem(KEY) ?? "null"); } catch { return null; } };
const ecrire = (s: Seance | null) => { try { if (s) localStorage.setItem(KEY, JSON.stringify(s)); else localStorage.removeItem(KEY); } catch { /* stockage bloqué : la séance vit en mémoire */ } };

import { pieger } from "./focusEvent";

const DUREES = [25, 50, 90];

/** Toujours monté (service du module) : affiche le mode focus plein écran quand il est ouvert. */
export function FocusService() {
  const [seance, setSeance] = useState<Seance | null>(lire);
  const [choix, setChoix] = useState<string | null>(null); // écran de choix ouvert, avec la tâche proposée
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const open = (e: Event) => setChoix((e as CustomEvent<string | undefined>).detail ?? "");
    const sync = (e: StorageEvent) => { if (e.key === KEY) { setSeance(lire()); setNow(Date.now()); } }; // autre onglet
    window.addEventListener("focus:open", open);
    window.addEventListener("storage", sync);
    return () => { window.removeEventListener("focus:open", open); window.removeEventListener("storage", sync); };
  }, []);

  useEffect(() => {
    if (!seance) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [seance]);

  useEffect(() => {
    if (!seance || seance.notified || now < seance.endAt) return;
    // relu sur l'appareil : si un autre onglet a déjà prévenu, on ne prévient pas une 2e fois
    const stocke = lire();
    if (stocke?.endAt === seance.endAt && stocke.notified) { setSeance(stocke); return; }
    const s = { ...seance, notified: true };
    ecrire(s);
    setSeance(s);
    systemNotify("Focus terminé", s.text ? `Fin de la séance : ${s.text}` : `${s.minutes} minutes de concentration, bravo.`);
  }, [now, seance]);

  const stop = () => { ecrire(null); setSeance(null); setChoix(null); };
  const start = (minutes: number, task?: string, text?: string) => {
    const s = { endAt: Date.now() + minutes * 60_000, minutes, task, text };
    ecrire(s); setSeance(s); setChoix(null); setNow(Date.now());
  };

  if (seance) return <Ecran seance={seance} now={now} onStop={stop} />;
  if (choix !== null) return <Choix initial={choix} onStart={start} onClose={() => setChoix(null)} />;
  return null;
}

function Choix({ initial, onStart, onClose }: { initial: string; onStart: (m: number, task?: string, text?: string) => void; onClose: () => void }) {
  const today = todayKey();
  const todos = trier((useTodos() ?? []).filter((t) => t.day <= today && !t.done));
  const [task, setTask] = useState(initial);
  const [minutes, setMinutes] = useState(25);
  const first = useRef<HTMLSelectElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    first.current?.focus();
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => { window.removeEventListener("keydown", esc); before?.focus?.(); };
  }, [onClose]);
  return (
    <div data-overlay className="fixed inset-0 z-50 grid place-items-center bg-ink/80 p-4 backdrop-blur-sm" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form role="dialog" aria-modal="true" aria-labelledby="focus-titre" onKeyDown={pieger} className="flex w-full max-w-md flex-col gap-4 rounded-2xl border border-line bg-panel p-5 shadow-2xl"
        onSubmit={(e) => { e.preventDefault(); const t = todos.find((x) => x.id === task); onStart(minutes, t?.id, t?.text); }}>
        <h2 id="focus-titre" className="text-lg font-semibold">Mode focus</h2>
        <label className="label">Sur quoi ?
          <select ref={first} className="input" value={task} onChange={(e) => setTask(e.target.value)}>
            <option value="">Sans tâche précise</option>
            {todos.map((t) => <option key={t.id} value={t.id}>{t.text}</option>)}
          </select>
        </label>
        <fieldset className="flex gap-2">
          <legend className="label mb-1">Durée</legend>
          {DUREES.map((m) => (
            <label key={m} className={`chip cursor-pointer has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[var(--accent)] ${minutes === m ? "chip-on" : ""}`}>
              <input type="radio" name="duree" className="sr-only" checked={minutes === m} onChange={() => setMinutes(m)} />{m} min
            </label>
          ))}
        </fieldset>
        <p className="text-sm text-muted">Tout le reste disparaît jusqu'à la fin. Une notification te prévient quand c'est fini.</p>
        <div className="flex gap-2">
          <button className="btn btn-accent" style={{ "--accent": "var(--color-lime)" } as React.CSSProperties}>Commencer</button>
          <button type="button" className="btn-ghost" onClick={onClose}>Annuler</button>
        </div>
      </form>
    </div>
  );
}

function Ecran({ seance, now, onStop }: { seance: Seance; now: number; onStop: () => void }) {
  const todos = useTodos();
  const t = todos?.find((x) => x.id === seance.task);
  const reste = Math.max(0, seance.endAt - now);
  const fini = reste === 0;
  const mm = String(Math.floor(reste / 60_000)).padStart(2, "0"), ss = String(Math.floor((reste % 60_000) / 1000)).padStart(2, "0");
  const part = 1 - reste / (seance.minutes * 60_000);
  const btn = useRef<HTMLButtonElement>(null);
  useEffect(() => { btn.current?.focus(); }, [fini]);
  return (
    <div data-overlay role="dialog" aria-modal="true" aria-label="Mode focus" onKeyDown={pieger} className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-8 bg-ink p-6 text-center"
      style={{ "--accent": "var(--color-lime)" } as React.CSSProperties}>
      <p className="text-sm text-muted">{fini ? "Séance terminée" : "Concentration"}</p>
      <h2 className="max-w-2xl text-2xl font-semibold sm:text-4xl">{seance.text ?? "Une chose à la fois."}</h2>
      <p className="font-mono text-6xl tabular-nums sm:text-8xl" role="timer" aria-live="off" aria-label={`${mm} minutes ${ss} secondes restantes`}>{mm}:{ss}</p>
      <div className="h-1.5 w-full max-w-md overflow-hidden rounded-full bg-line" aria-hidden="true"><div className="h-full bg-[var(--accent)] transition-[width] duration-1000" style={{ width: `${part * 100}%` }} /></div>
      <div className="flex flex-wrap justify-center gap-2">
        {t && !t.done && <button ref={fini ? btn : undefined} className="btn btn-accent" onClick={() => { void basculer(t); onStop(); }}>Tâche terminée</button>}
        <button ref={fini && !(t && !t.done) ? btn : !fini ? btn : undefined} className="btn" onClick={onStop}>{fini ? "Fermer" : "Arrêter le focus"}</button>
      </div>
      {fini && <p role="status" className="text-sm text-muted">{seance.minutes} minutes de concentration. Fais une vraie pause.</p>}
    </div>
  );
}
