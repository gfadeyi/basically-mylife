import { useId } from "react";

/** Ligne de réglage : libellé, explication facultative, interrupteur à droite. */
export function Interrupteur(props: { label: string; detail?: string; checked: boolean; disabled?: boolean; onChange: (on: boolean) => void }) {
  const id = useId();
  return (
    <div className="flex w-full items-center justify-between gap-4">
      <label htmlFor={id} className="min-w-0 text-sm">
        {props.label}
        {props.detail && <span className="block text-xs text-muted">{props.detail}</span>}
      </label>
      <input id={id} type="checkbox" role="switch" className="switch" checked={props.checked} disabled={props.disabled}
        onChange={(e) => props.onChange(e.target.checked)} /> {/* lu tout de suite : setPrefs relit plus tard */}
    </div>
  );
}
