import { useEffect, useState, type CSSProperties } from "react";
import { modules } from "./modules/registry";
import { Tile } from "./components/Tile";
import { SyncBadge, SyncPanel } from "./components/SyncPanel";
import { useSync } from "./components/useSync";
import { isDesktop } from "./core/platform";

function useHashRoute() {
  const read = () => window.location.hash.replace(/^#\/?/, "") || null;
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const on = () => setRoute(read());
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return route;
}

function useClock() {
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(id);
  }, []);
  return now;
}

function greeting(h: number) {
  if (h < 5) return "Encore debout";
  if (h < 12) return "Bonjour";
  if (h < 18) return "Bon après-midi";
  return "Bonsoir";
}

export default function App() {
  const route = useHashRoute();
  const now = useClock();
  const sync = useSync();
  const [syncOpen, setSyncOpen] = useState(false);

  const current = modules.find((m) => m.id === route) ?? null;
  const visible = current ? [current] : modules;
  const Page = current?.page;

  return (
    <div className="mx-auto flex min-h-full max-w-[1500px] flex-col gap-6 px-5 py-6 md:px-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <a href="#/" className="flex items-center gap-2 text-xs uppercase tracking-[0.25em] text-muted hover:text-text">
            <img src={`${import.meta.env.BASE_URL}logo.svg`} alt="" className="h-5 w-5" />
            Basically myLife{isDesktop && " · desktop"}
          </a>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight md:text-4xl">
            {greeting(now.getHours())}, yosh.
            <span className="ml-3 font-mono text-xl text-muted tabular-nums">
              {now.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}
            </span>
          </h1>
        </div>
        <nav className="flex flex-wrap items-center gap-2">
          <a href="#/" className={`chip ${!current ? "chip-on" : ""}`} style={{ "--accent": "var(--color-text)" } as CSSProperties}>
            Tout
          </a>
          {modules.map((m) => (
            <a
              key={m.id}
              href={`#/${m.id}`}
              className={`chip ${current?.id === m.id ? "chip-on" : ""}`}
              style={{ "--accent": m.accent } as CSSProperties}
            >
              {m.name}
            </a>
          ))}
          <SyncBadge sync={sync} onClick={() => setSyncOpen(true)} />
        </nav>
      </header>

      {Page ? (
        <main style={{ "--accent": current.accent } as CSSProperties} className="flex-1">
          <Page />
        </main>
      ) : (
        <main className="grid flex-1 grid-flow-dense auto-rows-[minmax(200px,auto)] grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          {visible.flatMap((m) =>
            m.tiles.map((t) => (
              <Tile key={`${m.id}.${t.id}`} title={t.title} module={m.name} accent={m.accent} size={t.size}>
                <t.component />
              </Tile>
            )),
          )}
        </main>
      )}

      {syncOpen && <SyncPanel sync={sync} onClose={() => setSyncOpen(false)} />}
    </div>
  );
}
