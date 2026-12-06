import type { CSSProperties, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes, MouseEvent } from "react";
import { openExternal } from "../../../core/platform";
import { PROFILES, type ProfileId } from "../profiles";
import { STATUSES, type ApplicationStatus } from "../types";

export const cx = (...c: (string | false | undefined | null)[]) => c.filter(Boolean).join(" ");
const tint = (color: string) => ({ "--tint": color } as CSSProperties);
const TINTED = "rounded-full px-2 py-0.5 text-[11px] font-medium text-[var(--tint)] bg-[color-mix(in_oklab,var(--tint)_14%,transparent)]";

export function ProfileBadge({ id }: { id?: ProfileId }) {
  if (!id) return <span className="rounded-full px-2 py-0.5 text-[11px] text-muted ring-1 ring-line">Non classé</span>;
  const p = PROFILES[id];
  return <span style={tint(p.color)} className={TINTED} title={p.label}>{p.short}</span>;
}

export function StatusBadge({ id }: { id: ApplicationStatus }) {
  const s = STATUSES.find((x) => x.id === id)!;
  return <span style={tint(s.color)} className={TINTED}>{s.label}</span>;
}

export function Card({ title, action, className, children }: { title?: ReactNode; action?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section className={cx("flex min-h-0 flex-col rounded-2xl border border-line bg-panel p-4 shadow-[0_1px_0_0_rgba(255,255,255,0.04)_inset]", className)}>
      {(title || action) && (
        <header className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold tracking-tight">{title}</h2>
          {action}
        </header>
      )}
      <div className="flex min-h-0 flex-1 flex-col">{children}</div>
    </section>
  );
}

export const Input = (p: InputHTMLAttributes<HTMLInputElement>) => <input {...p} className={cx("input", p.className)} />;
export const Select = (p: SelectHTMLAttributes<HTMLSelectElement>) => <select {...p} className={cx("input", p.className)} />;
export const Textarea = (p: TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea {...p} className={cx("input", p.className)} />;

export function Field({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={cx("flex flex-col gap-1.5", className)}>
      <span className="text-xs text-muted">{label}</span>
      {children}
    </label>
  );
}

/** Lien externe : navigateur par défaut dans le .exe, nouvel onglet sur le web. */
export function ExtLink({ href, className, children }: { href?: string; className?: string; children: ReactNode }) {
  if (!href) return <span className={className}>{children}</span>;
  const go = (e: MouseEvent) => { e.preventDefault(); e.stopPropagation(); void openExternal(href); };
  return <a href={href} onClick={go} className={cx("hover:text-[var(--accent)]", className)}>{children}</a>;
}

export const fmtDate = (iso?: string) =>
  iso ? new Date(iso.length === 10 ? `${iso}T12:00:00` : iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short" }) : "—";
