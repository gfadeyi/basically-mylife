import { useLayoutEffect, useRef, useState } from "react";
import type { Point } from "./stats";

const fmt = (n: number) => String(Math.round(n * 10) / 10).replace(".", ",");
const shortDay = (d: string) => new Date(`${d}T12:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });

/**
 * Courbe d'une seule série (titre = nom de la série, donc pas de légende) :
 * trait de 2 px, points de 8 px, survol avec infobulle, tableau des valeurs pour les lecteurs d'écran.
 */
export function LineChart({ points, unit, label }: { points: Point[]; unit: string; label: string }) {
  const [hover, setHover] = useState<number | null>(null);
  // largeur réelle en pixels : le texte des axes garde sa taille quelle que soit la largeur de l'écran
  const box = useRef<HTMLElement>(null);
  const [W, setW] = useState(600);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(240, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, [points.length === 0]);
  if (points.length === 0) return <p className="text-sm text-muted">Pas encore de données.</p>;
  const H = 200, P = { l: 40, r: 12, t: 12, b: 24 };
  const vals = points.map((p) => p.value);
  let lo = Math.min(...vals), hi = Math.max(...vals);
  if (hi - lo < 1) { lo -= 1; hi += 1; }
  const pad = (hi - lo) * 0.1;
  lo -= pad; hi += pad;
  const x = (i: number) => P.l + (points.length === 1 ? (W - P.l - P.r) / 2 : (i * (W - P.l - P.r)) / (points.length - 1));
  const y = (v: number) => P.t + (1 - (v - lo) / (hi - lo)) * (H - P.t - P.b);
  const ticks = [lo + pad, (lo + hi) / 2, hi - pad];
  const h = hover != null ? points[hover] : null;
  return (
    <figure className="relative" ref={box}>
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} className="block" role="img" aria-label={`${label} : ${points.length} mesures, de ${fmt(vals[0])} à ${fmt(vals.at(-1)!)} ${unit}`}
        onMouseLeave={() => setHover(null)}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={P.l} x2={W - P.r} y1={y(t)} y2={y(t)} stroke="var(--color-line)" strokeWidth="1" />
            <text x={P.l - 6} y={y(t) + 4} textAnchor="end" fontSize="11" fill="var(--color-muted)">{fmt(t)}</text>
          </g>
        ))}
        <text x={P.l} y={H - 6} fontSize="11" fill="var(--color-muted)">{shortDay(points[0].day)}</text>
        {points.length > 1 && <text x={W - P.r} y={H - 6} textAnchor="end" fontSize="11" fill="var(--color-muted)">{shortDay(points.at(-1)!.day)}</text>}
        <polyline fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinejoin="round" points={points.map((p, i) => `${x(i)},${y(p.value)}`).join(" ")} />
        {hover != null && <line x1={x(hover)} x2={x(hover)} y1={P.t} y2={H - P.b} stroke="var(--color-muted)" strokeDasharray="3 3" />}
        {points.map((p, i) => (
          <g key={i} onMouseEnter={() => setHover(i)}>
            <rect x={x(i) - 12} y={P.t} width="24" height={H - P.t - P.b} fill="transparent" />
            <circle cx={x(i)} cy={y(p.value)} r="4" fill="var(--accent)" stroke="var(--color-panel)" strokeWidth="2" />
          </g>
        ))}
      </svg>
      {h && (
        <div className="pointer-events-none absolute top-0 rounded-md border border-line bg-panel px-2 py-1 text-xs shadow" style={{ left: `${(x(hover!) / W) * 100}%`, transform: "translateX(-50%)" }}>
          <span className="text-muted">{shortDay(h.day)}</span> <strong>{fmt(h.value)} {unit}</strong>
        </div>
      )}
      <table className="sr-only">
        <caption>{label}</caption>
        <tbody>{points.map((p, i) => <tr key={i}><th scope="row">{p.day}</th><td>{fmt(p.value)} {unit}</td></tr>)}</tbody>
      </table>
    </figure>
  );
}

/** Barres horizontales d'une seule mesure (une teinte), valeur écrite au bout : lisible sans couleur. */
export function Bars({ rows, unit, max }: { rows: { label: string; value: number }[]; unit: string; max?: number }) {
  const m = max ?? Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="flex flex-col gap-1.5">
      {rows.map((r) => (
        <li key={r.label} className="grid grid-cols-[6.5rem_1fr_auto] items-center gap-2 text-sm" title={`${r.label} : ${fmt(r.value)} ${unit}`}>
          <span className="truncate capitalize text-muted">{r.label}</span>
          <span className="h-2.5 overflow-hidden rounded-full bg-panel-2">
            <span className="block h-full rounded-full bg-[var(--accent)]" style={{ width: `${Math.min(100, (r.value / m) * 100)}%` }} />
          </span>
          <span className="whitespace-nowrap text-right tabular-nums">{fmt(r.value)} {unit}</span>
        </li>
      ))}
    </ul>
  );
}
