import type { CSSProperties, ReactNode } from "react";
import type { TileSize } from "../core/module";

const SIZE: Record<TileSize, string> = {
  // Sur une seule colonne (téléphone), chaque tuile prend sa hauteur naturelle : pas de double hauteur vide.
  s: "col-span-1",
  wide: "col-span-1 md:col-span-2",
  tall: "col-span-1 md:row-span-2",
  l: "col-span-1 md:col-span-2 md:row-span-2",
};

/** Tuile du hub : un titre (pastille = couleur du module), puis une seule info principale. */
export function Tile(props: {
  title: string;
  module: string;
  accent: string;
  size: TileSize;
  index?: number;
  /** Mode « Personnaliser » : boutons de déplacement, taille, masquage. */
  controls?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      style={{ "--accent": props.accent, "--i": props.index ?? 0 } as CSSProperties}
      aria-label={`${props.title} (${props.module})`}
      className={`${SIZE[props.size]} card ${props.index != null ? "rise" : ""} transition hover:border-[color-mix(in_oklab,var(--accent)_40%,var(--color-line))] ${props.controls ? "border-dashed" : ""}`}
    >
      <h2 className="mb-4 flex items-center gap-2 text-base font-semibold">
        <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--accent)]" title={props.module} />
        <span className="min-w-0 flex-1 truncate">{props.title}</span>
      </h2>
      {props.controls && <div className="-mt-2 mb-3 flex flex-wrap items-center gap-1.5">{props.controls}</div>}
      <div className={`flex min-h-0 flex-1 flex-col ${props.controls ? "pointer-events-none opacity-60" : ""}`} inert={props.controls ? true : undefined}>{props.children}</div>
    </section>
  );
}
