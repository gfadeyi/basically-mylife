import type { CSSProperties, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes, MouseEvent } from "react";
import { openExternal } from "../../../core/platform";
import { PROFILES, type ProfileId } from "../profiles";
import { STATUSES, type ApplicationStatus } from "../types";

export const cx = (...c: (string | false | undefined | null)[]) => c.filter(Boolean).join(" ");
const tint = (color: string) => ({ "--tint": color } as CSSProperties);
export function ProfileBadge({ id }: { id?: ProfileId }) {
  if (!id) return <span className="badge">Non classé</span>;
  const p = PROFILES[id];
  return <span style={tint(p.color)} className="badge" title={p.label}>{p.short}</span>;
}

export function StatusBadge({ id }: { id: ApplicationStatus }) {
  const s = STATUSES.find((x) => x.id === id)!;
  return <span style={tint(s.color)} className="badge">{s.label}</span>;
}

export function Card({ title, action, className, children }: { title?: ReactNode; action?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section className={cx("card", className)} aria-label={typeof title === "string" ? title : undefined}>
      {(title || action) && (
        <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="min-w-0 max-w-full text-base font-semibold">{title}</h2>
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
      <span className="label">{label}</span>
      {children}
    </label>
  );
}

/** Lien externe : navigateur par défaut dans le .exe, nouvel onglet sur le web. */
export function ExtLink({ href, className, children }: { href?: string; className?: string; children: ReactNode }) {
  if (!href) return <span className={className}>{children}</span>;
  const go = (e: MouseEvent) => { e.preventDefault(); e.stopPropagation(); void openExternal(href); };
  // les boutons gardent leur propre survol
  return <a href={href} onClick={go} className={cx(!className?.includes("btn") && "hover:text-[var(--accent)]", className)}>{children}</a>;
}

export const fmtDate = (iso?: string) =>
  iso ? new Date(iso.length === 10 ? `${iso}T12:00:00` : iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short" }) : "—";
