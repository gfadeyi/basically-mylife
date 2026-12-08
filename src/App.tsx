import { useEffect, useState, type CSSProperties } from "react";
import { modules } from "./modules/registry";
import { Tile } from "./components/Tile";
import { SignedOutBanner, SyncBadge, SyncPanel } from "./components/SyncPanel";
import { useSync } from "./components/useSync";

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

  const current = modules.find((m) => m.id === route?.split("/")[0]) ?? null; // #/sport/seance -> module sport
  const visible = current ? [current] : modules;
  const Page = current?.page;

  return (
    <div className="mx-auto flex min-h-full max-w-[1440px] flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8">
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="min-w-0">
          <a href="#/" className="flex items-center gap-2 text-sm font-medium text-muted hover:text-text">
            <img src={`${import.meta.env.BASE_URL}logo.svg`} alt="" className="h-5 w-5" />
            Basically myLife
          </a>
          <h1 className="mt-1 flex items-baseline gap-3 text-3xl font-semibold tracking-tight">
            {greeting(now.getHours())}, yosh.
            <span className="text-xl font-medium text-muted tabular-nums">
              {now.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}
            </span>
          </h1>
        </div>
        <nav aria-label="Modules" className="flex flex-wrap items-center gap-2">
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
          {modules.map((m) => m.badge && <m.badge key={`badge-${m.id}`} />)}
          <SyncBadge sync={sync} onClick={() => setSyncOpen(true)} />
        </nav>
      </header>

      <SignedOutBanner sync={sync} onClick={() => setSyncOpen(true)} />

      {Page ? (
        <main style={{ "--accent": current.accent } as CSSProperties} className="flex-1">
          <Page />
        </main>
      ) : (
        <main className="grid flex-1 grid-flow-dense grid-cols-1 gap-4 md:auto-rows-[minmax(13rem,auto)] md:grid-cols-2 xl:grid-cols-4">
          {visible.flatMap((m) =>
            m.tiles.map((t) => (
              <Tile key={`${m.id}.${t.id}`} title={t.title} module={m.name} accent={m.accent} size={t.size}>
                <t.component />
              </Tile>
            )),
          )}
        </main>
      )}

      {modules.map((m) => m.service && <m.service key={m.id} />)}
      {syncOpen && <SyncPanel sync={sync} onClose={() => setSyncOpen(false)} />}
    </div>
  );
}
