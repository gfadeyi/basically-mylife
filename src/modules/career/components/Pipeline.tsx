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
          <button key={p.id} onClick={() => setFilter(p.id as ProfileId | "all")}
            className={cx("rounded-full px-3 py-1 text-xs transition",
              filter === p.id ? "bg-[color-mix(in_oklab,var(--accent)_18%,transparent)] text-[var(--accent)]" : "bg-white/5 text-muted hover:text-text")}>
            {p.short}
          </button>
        ))}
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher…"
          className="ml-auto w-48 rounded-full border border-line bg-ink/60 px-3 py-1 text-xs text-text outline-none focus:border-[var(--accent)]" />
      </div>

      <div className="grid min-h-0 auto-cols-[minmax(13rem,1fr)] grid-flow-col gap-3 overflow-x-auto pb-2">
        {STATUSES.map((s) => {
          const col = visible.filter((a) => a.status === s.id);
          return (
            <div key={s.id}
              onDragOver={(e) => { e.preventDefault(); setOver(s.id); }}
              onDragLeave={() => setOver((o) => (o === s.id ? null : o))}
              onDrop={(e) => drop(s.id, e.dataTransfer.getData("text/plain"))}
              className={cx("flex min-h-40 flex-col gap-2 rounded-2xl p-2 transition",
                over === s.id ? "bg-[color-mix(in_oklab,var(--accent)_10%,transparent)] ring-1 ring-[var(--accent)]" : "bg-ink/40")}>
              <div className="flex items-center justify-between px-1 py-1">
                <StatusBadge id={s.id} />
                <span className="text-xs text-muted">{col.length}</span>
              </div>
              {col.map((a) => (
                <article key={a.id} draggable
                  onDragStart={(e) => e.dataTransfer.setData("text/plain", a.id)}
                  onClick={() => onOpen(a)}
                  className="cursor-pointer rounded-xl border border-line bg-panel-2 p-3 transition hover:border-[var(--accent)]">
                  <div className="mb-1 flex items-start justify-between gap-2">
                    <p className="text-sm font-medium leading-snug text-text">{a.company}</p>
                    <ProfileBadge id={a.profile} />
                  </div>
                  <p className="line-clamp-2 text-xs text-muted">{a.position}</p>
                  {a.nextFollowupAt && (
                    <p className={cx("mt-2 text-[11px]", isDue(a) ? "font-medium text-[#f5c45e]" : "text-muted")}>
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
