export function Placeholder(props: { lines: string[] }) {
  return (
    <div className="flex flex-1 flex-col justify-between gap-4">
      <ul className="space-y-2 text-sm text-muted">
        {props.lines.map((l) => (
          <li key={l} className="flex gap-2">
            <span className="text-[var(--accent)]">›</span>
            {l}
          </li>
        ))}
      </ul>
      <span className="badge self-start">Bientôt</span>
    </div>
  );
}
