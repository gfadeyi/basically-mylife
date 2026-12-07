import { useMemo, useState } from "react";
import { STATUSES, type Application, type ApplicationStatus } from "../types";
import { statusChange, isDue } from "../automation";
import { updateApplication } from "../data";
import { PROFILE_LIST, type ProfileId } from "../profiles";
import { ProfileBadge, StatusBadge, cx, fmtDate } from "./ui";

/** Kanban des candidatures : glisser une carte d'une colonne à l'autre change son statut. */
export function Pipeline({ apps, onOpen }: { apps: Application[]; onOpen: (a: Application) => void }) {
  const [filter, setFilter] = useState<ProfileId | "all">("all");
  const [q, setQ] = useState("");
  const [over, setOver] = useState<ApplicationStatus | null>(null);

  const visible = useMemo(() => {
    const s = q.trim().toLowerCase();
    return apps
      .filter((a) => filter === "all" || a.profile === filter)
      .filter((a) => !s || `${a.company} ${a.position} ${a.notes ?? ""}`.toLowerCase().includes(s))
      .sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
  }, [apps, filter, q]);

  async function drop(status: ApplicationStatus, id: string) {
    setOver(null);
    const app = apps.find((a) => a.id === id);
    if (app && app.status !== status) await updateApplication(id, statusChange(app, status));
  }

  return (
    <div className="flex min-h-0 flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        {[{ id: "all", short: "Tous" }, ...PROFILE_LIST].map((p) => (
          <button key={p.id} onClick={() => setFilter(p.id as ProfileId | "all")} aria-pressed={filter === p.id}
            className={cx("chip", filter === p.id && "chip-on")}>
            {p.short}
          </button>
        ))}
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher…"
          aria-label="Rechercher une candidature" className="input w-full py-1.5 sm:ml-auto sm:w-56" />
      </div>

      <div className="grid min-h-0 auto-cols-[minmax(14rem,1fr)] grid-flow-col gap-3 overflow-x-auto pb-2">
        {STATUSES.map((s) => {
          const col = visible.filter((a) => a.status === s.id);
          return (
            <div key={s.id}
              onDragOver={(e) => { e.preventDefault(); setOver(s.id); }}
              onDragLeave={() => setOver((o) => (o === s.id ? null : o))}
              onDrop={(e) => drop(s.id, e.dataTransfer.getData("text/plain"))}
              className={cx("flex min-h-40 flex-col gap-2 rounded-xl p-2 transition",
                over === s.id ? "bg-[color-mix(in_oklab,var(--accent)_10%,transparent)] ring-1 ring-[var(--accent)]" : "bg-ink/40")}>
              <div className="flex items-center justify-between px-1 py-1">
                <StatusBadge id={s.id} />
                <span className="text-sm tabular-nums text-muted">{col.length}</span>
              </div>
              {col.map((a) => (
                <article key={a.id} draggable
                  onDragStart={(e) => e.dataTransfer.setData("text/plain", a.id)}
                  onClick={() => onOpen(a)} role="button" tabIndex={0}
                  onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onOpen(a))}
                  className="cursor-pointer rounded-xl border border-line bg-panel-2 p-3 transition hover:border-[var(--accent)]">
                  <p className="text-sm font-semibold leading-snug">{a.company}</p>
                  <p className="mt-0.5 line-clamp-2 text-sm text-muted">{a.position}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-2"><ProfileBadge id={a.profile} /></div>
                  {a.nextFollowupAt && (
                    <p className={cx("mt-2 text-xs", isDue(a) ? "font-medium text-amber" : "text-muted")}>
                      ↻ relance {fmtDate(a.nextFollowupAt)}
                    </p>
                  )}
                </article>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}
