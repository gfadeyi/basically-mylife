import type { Muscle } from "./model";

/** Paliers de séries hebdo (une teinte, du clair au foncé) ; 10-20 séries par muscle = zone efficace. */
const LEVELS = [
  { min: 0, label: "0", mix: 0 },
  { min: 1, label: "1-5", mix: 30 },
  { min: 6, label: "6-9", mix: 55 },
  { min: 10, label: "10-14", mix: 80 },
  { min: 15, label: "15+", mix: 100 },
];
const level = (n: number) => [...LEVELS].reverse().find((l) => n >= l.min)!;
const fill = (n: number) => {
  const l = level(n);
  return l.mix ? `color-mix(in oklab, var(--accent) ${l.mix}%, var(--color-panel-2))` : "var(--color-panel-2)";
};

type Shape = { m: Muscle; d: string };
// silhouettes simplifiées (100 x 200), face puis dos
const FRONT: Shape[] = [
  { m: "épaules", d: "M28 42 q-8 2 -9 14 l10 2 q2 -10 8 -13z M72 42 q8 2 9 14 l-10 2 q-2 -10 -8 -13z" },
  { m: "pectoraux", d: "M36 44 h13 v16 q-8 3 -15 -2 q-1 -9 2 -14z M51 44 h13 q3 5 2 14 q-7 5 -15 2z" },
  { m: "biceps", d: "M19 58 l10 2 l-2 22 l-9 -1z M81 58 l-10 2 l2 22 l9 -1z" },
  { m: "avant-bras", d: "M18 83 l9 1 l-3 24 l-8 -1z M82 83 l-9 1 l3 24 l8 -1z" },
  { m: "abdos", d: "M38 62 h24 l-2 34 h-20z" },
  { m: "quadriceps", d: "M36 100 h13 l-2 46 h-10z M51 100 h13 l-1 46 h-10z" },
  { m: "mollets", d: "M38 150 h9 l-1 36 h-7z M53 150 h9 l-1 36 h-7z" },
];
const BACK: Shape[] = [
  { m: "épaules", d: "M28 42 q-8 2 -9 14 l10 2 q2 -10 8 -13z M72 42 q8 2 9 14 l-10 2 q-2 -10 -8 -13z" },
  { m: "dos", d: "M36 44 h28 q4 14 -2 30 h-24 q-6 -16 -2 -30z" },
  { m: "triceps", d: "M19 58 l10 2 l-2 22 l-9 -1z M81 58 l-10 2 l2 22 l9 -1z" },
  { m: "avant-bras", d: "M18 83 l9 1 l-3 24 l-8 -1z M82 83 l-9 1 l3 24 l8 -1z" },
  { m: "lombaires", d: "M39 76 h22 l-1 16 h-20z" },
  { m: "fessiers", d: "M37 94 h26 q2 10 -2 16 h-22 q-4 -6 -2 -16z" },
  { m: "ischios", d: "M37 112 h12 l-2 34 h-9z M51 112 h12 l-1 34 h-9z" },
  { m: "mollets", d: "M38 150 h9 l-1 36 h-7z M53 150 h9 l-1 36 h-7z" },
];
const HEAD = "M50 8 a10 11 0 1 0 0.1 0z M45 30 h10 v8 h-10z";

function Figure({ shapes, sets, title }: { shapes: Shape[]; sets: Map<Muscle, number>; title: string }) {
  return (
    <figure className="flex flex-col items-center gap-1">
      <svg viewBox="0 0 100 196" className="h-64 w-auto sm:h-72" role="img" aria-label={title}>
        <path d={HEAD} fill="var(--color-panel-2)" />
        {shapes.map((s) => (
          <path key={s.m + s.d.length} d={s.d} fill={fill(sets.get(s.m) ?? 0)} stroke="var(--color-panel)" strokeWidth="1">
            <title>{`${s.m} : ${Math.round((sets.get(s.m) ?? 0) * 10) / 10} séries`}</title>
          </path>
        ))}
      </svg>
      <figcaption className="text-xs text-muted">{title}</figcaption>
    </figure>
  );
}

/** Carte du corps : chaque muscle coloré selon ses séries de la semaine. */
export function BodyMap({ sets }: { sets: Map<Muscle, number> }) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex justify-center gap-6">
        <Figure shapes={FRONT} sets={sets} title="Face" />
        <Figure shapes={BACK} sets={sets} title="Dos" />
      </div>
      <ul className="flex flex-wrap justify-center gap-3 text-xs text-muted" aria-label="Légende : séries dans la semaine">
        {LEVELS.map((l) => (
          <li key={l.label} className="flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-sm border border-line" style={{ background: fill(l.min) }} />
            {l.label} séries
          </li>
        ))}
      </ul>
    </div>
  );
}
