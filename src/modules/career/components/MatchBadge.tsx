import { cvMatch } from "../match";
import { useModeleCv } from "../data";
import type { CSSProperties } from "react";

/** « CV 70 % » : part des compétences demandées par l'offre présentes dans ton CV, avec le détail au survol. */
export function MatchBadge({ title, description, detail = false }: { title?: string; description?: string; detail?: boolean }) {
  const m = cvMatch({ title, description }, useModeleCv() ?? null);
  if (m.score === null) return null;
  const tint = m.score >= 70 ? "var(--color-lime)" : m.score >= 40 ? "var(--color-amber)" : "var(--color-coral)";
  const tip = `Dans ton CV : ${m.covered.join(", ") || "—"}\nManquant : ${m.missing.join(", ") || "rien"}`;
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <span title={tip} style={{ "--tint": tint } as CSSProperties} className="badge">CV {m.score} %</span>
      {detail && m.missing.length > 0 && <span className="text-xs text-muted">manque : {m.missing.slice(0, 5).join(", ")}</span>}
    </span>
  );
}
