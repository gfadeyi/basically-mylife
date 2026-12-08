/** Ouvre le mode focus depuis n'importe où (palette, onglet Tâches). Fichier sans dépendance pour éviter un import circulaire. */
export const ouvrirFocus = (task?: string) => { window.dispatchEvent(new CustomEvent("focus:open", { detail: task })); };

/** Garde le focus clavier dans une fenêtre (Tab et Maj+Tab bouclent sur ses éléments). */
export function pieger(e: React.KeyboardEvent<HTMLElement>) {
  if (e.key !== "Tab") return;
  const els = [...e.currentTarget.querySelectorAll<HTMLElement>("button, select, input, textarea, a[href]")].filter((x) => !x.hasAttribute("disabled") && x.offsetParent !== null);
  if (!els.length) return;
  const i = els.indexOf(document.activeElement as HTMLElement);
  const next = e.shiftKey ? (i <= 0 ? els.length - 1 : i - 1) : (i === -1 || i === els.length - 1 ? 0 : i + 1);
  e.preventDefault();
  els[next].focus();
}
