import { useEffect, useState, type CSSProperties } from "react";
import { isDesktop } from "../core/platform";

type Update = Awaited<ReturnType<typeof import("@tauri-apps/plugin-updater").check>>;

const FIRST_CHECK_MS = 5_000;
const EVERY_MS = 6 * 60 * 60 * 1000;

/**
 * .exe uniquement : vérifie au démarrage puis toutes les 6 h si une nouvelle version
 * a été publiée (latest.json sur IONOS) et propose de l'installer.
 * Les builds locaux n'ont pas le module de mise à jour : la vérification échoue en silence.
 */
export function UpdateBanner() {
  const [update, setUpdate] = useState<NonNullable<Update> | null>(null);
  const [current, setCurrent] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    if (!isDesktop) return;
    let stop = false;
    const run = async () => {
      try {
        const { check } = await import("@tauri-apps/plugin-updater");
        const found = await check();
        if (!stop && found) {
          setUpdate(found);
          setCurrent(found.currentVersion);
          setHidden(false);
        }
      } catch {
        // Pas de module de mise à jour (build local) ou pas de réseau : on réessaiera plus tard.
      }
    };
    const first = window.setTimeout(run, FIRST_CHECK_MS);
    const id = window.setInterval(run, EVERY_MS);
    return () => {
      stop = true;
      window.clearTimeout(first);
      window.clearInterval(id);
    };
  }, []);

  if (!update || hidden) return null;

  async function install() {
    if (!update) return;
    setError(null);
    setProgress(0);
    let total = 0;
    let done = 0;
    try {
      await update.downloadAndInstall((e) => {
        if (e.event === "Started") total = e.data.contentLength ?? 0;
        if (e.event === "Progress") {
          done += e.data.chunkLength;
          setProgress(total ? Math.min(99, Math.round((done / total) * 100)) : 50);
        }
        if (e.event === "Finished") setProgress(100);
      });
      const { relaunch } = await import("@tauri-apps/plugin-process");
      await relaunch();
    } catch (e) {
      setProgress(null);
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  return (
    <div
      style={{ "--accent": "var(--color-lime)" } as CSSProperties}
      className="fixed bottom-5 right-5 z-40 max-md:bottom-24 w-[min(360px,calc(100vw-2.5rem))] space-y-3 rounded-2xl border border-line bg-panel p-4 shadow-2xl"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold">Mise à jour disponible</p>
          <p className="font-mono text-xs text-muted">
            v{current} → <span className="text-[var(--accent)]">v{update.version}</span>
          </p>
        </div>
        {progress === null && (
          <button className="text-muted hover:text-text" onClick={() => setHidden(true)} aria-label="Plus tard">
            ×
          </button>
        )}
      </div>
      {update.body && <p className="line-clamp-3 text-xs text-muted">{update.body}</p>}
      {progress !== null ? (
        <div className="space-y-1">
          <div className="h-1.5 overflow-hidden rounded-full bg-line">
            <div className="h-full bg-[var(--accent)] transition-all" style={{ width: `${progress}%` }} />
          </div>
          <p className="text-xs text-muted">
            {progress < 100 ? `Téléchargement… ${progress} %` : "Installation, l'appli va redémarrer…"}
          </p>
        </div>
      ) : (
        <div className="flex gap-2">
          <button className="btn-accent" onClick={install}>
            Installer et redémarrer
          </button>
          <button className="btn" onClick={() => setHidden(true)}>
            Plus tard
          </button>
        </div>
      )}
      {error && <p className="text-xs text-coral">Échec : {error}</p>}
    </div>
  );
}
