import type { CSSProperties, ReactNode } from "react";
import type { TileSize } from "../core/module";

const SIZE: Record<TileSize, string> = {
  s: "col-span-1 row-span-1",
  wide: "col-span-1 md:col-span-2 row-span-1",
  tall: "col-span-1 row-span-2",
  l: "col-span-1 md:col-span-2 row-span-2",
};

export function Tile(props: {
  title: string;
  module: string;
  accent: string;
  size: TileSize;
  children: ReactNode;
}) {
  return (
    <section
      style={{ "--accent": props.accent } as CSSProperties}
      className={`${SIZE[props.size]} group relative flex min-h-0 flex-col overflow-hidden rounded-2xl border border-line
        bg-panel p-4 shadow-[0_1px_0_0_rgba(255,255,255,0.04)_inset] transition hover:border-[color-mix(in_oklab,var(--accent)_45%,var(--color-line))]`}
    >
      <header className="mb-3 flex items-center justify-between">
        <h2 className="text-sm font-semibold tracking-tight">{props.title}</h2>
        <span className="flex items-center gap-1.5 text-[11px] uppercase tracking-widest text-muted">
          <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
          {props.module}
        </span>
      </header>
      <div className="flex min-h-0 flex-1 flex-col">{props.children}</div>
    </section>
  );
}
