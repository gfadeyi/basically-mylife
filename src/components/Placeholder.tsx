export function Placeholder(props: { lines: string[] }) {
  return (
    <div className="flex flex-1 flex-col justify-between gap-3">
      <ul className="space-y-1.5 text-sm text-muted">
        {props.lines.map((l) => (
          <li key={l} className="flex gap-2">
            <span className="text-[var(--accent)]">›</span>
            {l}
          </li>
        ))}
      </ul>
      <span className="self-start rounded-full border border-dashed border-line px-2.5 py-0.5 text-[11px] text-muted">
        Module en construction
      </span>
    </div>
  );
}
