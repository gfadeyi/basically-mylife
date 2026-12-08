import { useMemo, useState } from "react";
import { COLUMNS, STATUSES, type Application, type ApplicationStatus } from "../types";
import { statusChange, isDue } from "../automation";
import { updateApplication } from "../data";
import { PROFILE_LIST, type ProfileId } from "../profiles";
import { ProfileBadge, StatusBadge, cx, fmtDate } from "./ui";

type Mode = "tableau" | "liste";

/** Candidatures : tableau en colonnes (glisser une carte change son statut) ou liste compacte. */
export function Pipeline({ apps, onOpen }: { apps: Application[]; onOpen: (a: Application) => void }) {
  const [filter, setFilter] = useState<ProfileId | "all">("all");
  const [q, setQ] = useState("");
  const [over, setOver] = useState<ApplicationStatus | null>(null);
  const [mode, setMode] = useState<Mode>(() => (localStorage.getItem("career.vue") as Mode) ?? "tableau");
  const pick = (m: Mode) => { setMode(m); localStorage.setItem("career.vue", m); };

  const visible = useMemo(() => {
    const s = q.trim().toLowerCase();
    return apps
      .filter((a) => filter === "all" || a.profile === filter)
      .filter((a) => !s || `${a.company} ${a.position} ${a.notes ?? ""}`.toLowerCase().includes(s))
      .sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
  }, [apps, filter, q]);

  const move = async (app: Application, status: ApplicationStatus) => {
    if (app.status !== status) await updateApplication(app.id, statusChange(app, status));
  };

  async function drop(column: (typeof COLUMNS)[number], id: string) {
    setOver(null);
    const app = apps.find((a) => a.id === id);
    // déjà dans la colonne (ex. « Offre reçue » dans Réponse / Refus) : on ne touche pas au statut exact
    if (app && !column.statuses.includes(app.status)) await move(app, column.id);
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
        <span className="tabs sm:ml-auto" role="group" aria-label="Affichage">
          {(["tableau", "liste"] as Mode[]).map((m) => (
            <button key={m} aria-pressed={mode === m} onClick={() => pick(m)} className={cx("tab", mode === m && "tab-on")}>
              {m === "tableau" ? "Tableau" : "Liste"}
            </button>
          ))}
        </span>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher…"
          aria-label="Rechercher une candidature" className="input w-full py-1.5 sm:w-56" />
      </div>

      {mode === "liste" ? <List apps={visible} onOpen={onOpen} onMove={move} /> : (
        <div className="grid min-h-0 auto-cols-[minmax(15rem,1fr)] grid-flow-col gap-3 overflow-x-auto pb-2">
          {COLUMNS.map((c) => {
            const col = visible.filter((a) => c.statuses.includes(a.status));
            return (
              <div key={c.id}
                onDragOver={(e) => { e.preventDefault(); setOver(c.id); }}
                onDragLeave={() => setOver((o) => (o === c.id ? null : o))}
                onDrop={(e) => drop(c, e.dataTransfer.getData("text/plain"))}
                className={cx("flex min-h-40 flex-col gap-2 rounded-xl p-2 transition",
                  over === c.id ? "bg-[color-mix(in_oklab,var(--accent)_10%,transparent)] ring-1 ring-[var(--accent)]" : "bg-ink/40")}>
                <div className="flex items-center justify-between px-1 py-1">
                  <h3 className="text-sm font-semibold">{c.label}</h3>
                  <span className="text-sm tabular-nums text-muted">{col.length}</span>
                </div>
                {col.map((a) => (
                  <article key={a.id} draggable
                    onDragStart={(e) => e.dataTransfer.setData("text/plain", a.id)}
                    onClick={() => onOpen(a)}
                    className="cursor-pointer rounded-xl border border-line bg-panel-2 p-3 transition hover:border-[var(--accent)] has-[button:focus-visible]:border-[var(--accent)]">
                    {/* clic n'importe où sur la carte (souris, glisser-déposer intact) ; au clavier, ce bouton : pas de bouton autour du menu de statut */}
                    <button type="button" onClick={(e) => { e.stopPropagation(); onOpen(a); }} className="block text-left text-sm font-semibold leading-snug focus-visible:outline-none">{a.company}</button>
                    <p className="mt-0.5 line-clamp-2 text-sm text-muted">{a.position}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <ProfileBadge id={a.profile} />
                      {c.statuses.length > 1 && <StatusBadge id={a.status} />}
                    </div>
                    <Followup a={a} />
                    {/* sur téléphone, pas de glisser-déposer : on change le statut ici */}
                    <StatusMenu a={a} onMove={move} className="mt-2 w-full md:hidden" />
                  </article>
                ))}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function Followup({ a }: { a: Application }) {
  if (!a.nextFollowupAt) return null;
  return (
    <p className={cx("mt-2 text-xs", isDue(a) ? "font-medium text-amber" : "text-muted")}>
      ↻ relance {fmtDate(a.nextFollowupAt)}
    </p>
  );
}

function StatusMenu({ a, onMove, className }: { a: Application; onMove: (a: Application, s: ApplicationStatus) => void; className?: string }) {
  return (
    <select value={a.status} aria-label={`Statut de ${a.company}`} className={cx("input py-1 text-sm", className)}
      onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}
      onChange={(e) => onMove(a, e.target.value as ApplicationStatus)}>
      {STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
    </select>
  );
}

function List({ apps, onOpen, onMove }: { apps: Application[]; onOpen: (a: Application) => void; onMove: (a: Application, s: ApplicationStatus) => void }) {
  if (apps.length === 0) return <p className="py-10 text-center text-sm text-muted">Aucune candidature ici.</p>;
  return (
    <ul className="divide-y divide-line rounded-xl border border-line">
      {apps.map((a) => (
        <li key={a.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2.5">
          <button onClick={() => onOpen(a)} className="min-w-0 flex-1 basis-56 text-left hover:text-[var(--accent)]">
            <p className="truncate text-sm font-semibold">{a.company}</p>
            <p className="truncate text-sm text-muted">{a.position}</p>
          </button>
          <ProfileBadge id={a.profile} />
          <span className="text-xs text-muted sm:w-24">{a.appliedAt ? `envoyée ${fmtDate(a.appliedAt)}` : "pas envoyée"}</span>
          <span className={cx("text-xs sm:w-24", !a.nextFollowupAt && "hidden sm:block", isDue(a) ? "font-medium text-amber" : "text-muted")}>
            {a.nextFollowupAt ? `↻ ${fmtDate(a.nextFollowupAt)}` : ""}
          </span>
          <StatusMenu a={a} onMove={onMove} className="w-full sm:w-36" />
        </li>
      ))}
    </ul>
  );
}
