import { cvMatch } from "../match";
import { cx } from "./ui";

/** « CV 70 % » : part des compétences demandées par l'offre présentes dans ton CV, avec le détail au survol. */
export function MatchBadge({ title, description, detail = false }: { title?: string; description?: string; detail?: boolean }) {
  const m = cvMatch({ title, description });
  if (m.score === null) return null;
  const tone = m.score >= 70 ? "bg-lime/15 text-lime" : m.score >= 40 ? "bg-[#f5c45e]/15 text-[#f5c45e]" : "bg-coral/15 text-coral";
  const tip = `Dans ton CV : ${m.covered.join(", ") || "—"}\nManquant : ${m.missing.join(", ") || "rien"}`;
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <span title={tip} className={cx("rounded-full px-2 py-0.5 text-[11px] font-medium", tone)}>CV {m.score} %</span>
      {detail && m.missing.length > 0 && <span className="text-[11px] text-muted">manque : {m.missing.slice(0, 5).join(", ")}</span>}
    </span>
  );
}
