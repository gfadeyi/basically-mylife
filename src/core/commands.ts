// Palette de commandes (Ctrl+K) et raccourcis clavier : fonctions pures, testées par scripts/check-hub.ts.

export interface Commande { id: string; label: string; group: string; keywords?: string; href?: string; run?: () => void | Promise<void> }

/** Minuscules sans accents, pour chercher « ecole » ou « reglages » sans taper les accents. */
export const norm = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();

/** Commandes dont le libellé ou les mots-clés contiennent tous les mots tapés, celles qui commencent par la recherche d'abord. */
export function filtrer(cmds: Commande[], q: string): Commande[] {
  const words = norm(q).split(/\s+/).filter(Boolean);
  if (!words.length) return cmds;
  return cmds
    .map((c) => ({ c, hay: norm(`${c.label} ${c.group} ${c.keywords ?? ""}`), label: norm(c.label) }))
    .filter((x) => words.every((w) => x.hay.includes(w)))
    .sort((a, b) => Number(b.label.startsWith(words[0])) - Number(a.label.startsWith(words[0])))
    .map((x) => x.c);
}

/** Raccourcis « g » puis une lettre : aller à une page. */
export const ALLER: Record<string, { href: string; label: string }> = {
  a: { href: "#/aujourdhui", label: "Aujourd'hui" },
  t: { href: "#/", label: "Tout (accueil)" },
  p: { href: "#/productivity", label: "Productivité" },
  e: { href: "#/ecole", label: "École" },
  s: { href: "#/sport", label: "Sport" },
  c: { href: "#/career", label: "Carrière" },
  r: { href: "#/parametres", label: "Paramètres" },
  n: { href: "#/nouveautes", label: "Nouveautés" },
};

/** Une fenêtre, un tiroir ou la séance en cours est ouvert : les raccourcis ne doivent ni naviguer ni ouvrir la palette dessous. */
export const fenetreOuverte = () =>
  !!document.querySelector('[aria-modal="true"], dialog[open], [role="dialog"], [data-overlay]');

/** Vrai si la touche est tapée dans un champ : les raccourcis à une lettre ne doivent pas s'y déclencher. */
export const dansUnChamp = (el: EventTarget | null) =>
  el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
