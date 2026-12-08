// Budget : calculs purs en centimes (pas d'erreur d'arrondi), testés par scripts/check-productivite.ts.

export interface Operation { date: string; cents: number; category: string; label: string } // cents < 0 = dépense
export interface Enveloppe { category: string; cents: number } // plafond mensuel de dépense, positif

export const CATEGORIES = [
  { id: "courses", label: "Courses", emoji: "🛒" },
  { id: "logement", label: "Logement", emoji: "🏠" },
  { id: "transport", label: "Transport", emoji: "🚆" },
  { id: "sorties", label: "Sorties", emoji: "🍕" },
  { id: "abonnements", label: "Abonnements", emoji: "📺" },
  { id: "sante", label: "Santé", emoji: "💊" },
  { id: "etudes", label: "Études", emoji: "🎓" },
  { id: "shopping", label: "Shopping", emoji: "🛍️" },
  { id: "revenus", label: "Revenus", emoji: "💶" },
  { id: "autre", label: "Autre", emoji: "📦" },
];

/**
 * « 12,50 », « 12.5 », « -3 », « 1 200,00 », « 12 € » → centimes ; null si illisible.
 * Les espaces ne sont admis qu'entre milliers (« 1 200 ») : « 12 50 » ou « 12€50 » sont refusés plutôt que lus 1 250.
 */
export function parseMontant(s: string): number | null {
  const t = s.trim().replace(/^€\s*|\s*€$/g, "");
  const ok = /^[-+]?(\d{1,3}([ \u00a0\u202f]\d{3})+|\d+)([.,]\d{1,2})?$/.test(t);
  if (!ok) return null;
  return Math.round(Number(t.replace(/[ \u00a0\u202f]/g, "").replace(",", ".")) * 100);
}

export const euros = (cents: number) =>
  (cents / 100).toLocaleString("fr-FR", { style: "currency", currency: "EUR" });

export const mois = (date: string) => date.slice(0, 7); // YYYY-MM

/** Bilan d'un mois : revenus, dépenses (positif), solde, dépenses par catégorie triées. */
export function bilanMois(ops: Operation[], m: string) {
  const du = ops.filter((o) => mois(o.date) === m);
  const revenus = du.filter((o) => o.cents > 0).reduce((s, o) => s + o.cents, 0);
  const depenses = du.filter((o) => o.cents < 0).reduce((s, o) => s - o.cents, 0);
  const parCat = new Map<string, number>();
  for (const o of du) if (o.cents < 0) parCat.set(o.category, (parCat.get(o.category) ?? 0) - o.cents);
  return {
    revenus, depenses, solde: revenus - depenses,
    parCategorie: [...parCat].map(([category, cents]) => ({ category, cents })).sort((a, b) => b.cents - a.cents),
  };
}

/** État d'une enveloppe sur le mois : dépensé, reste, part (0..), dépassée. */
export function enveloppe(ops: Operation[], m: string, e: Enveloppe) {
  const depense = ops.filter((o) => mois(o.date) === m && o.category === e.category && o.cents < 0).reduce((s, o) => s - o.cents, 0);
  return { depense, reste: e.cents - depense, part: e.cents > 0 ? depense / e.cents : 0, depassee: depense > e.cents };
}

/** Dépenses des n derniers mois jusqu'à m inclus (le plus ancien d'abord). */
export function historique(ops: Operation[], m: string, n = 6) {
  const [y, mo] = m.split("-").map(Number);
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(y, mo - 1 - (n - 1 - i), 1);
    const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    return { mois: k, depenses: bilanMois(ops, k).depenses };
  });
}

/** Export CSV (séparateur « ; », lisible par Excel en français). */
export function versCsv(ops: Operation[]): string {
  // une cellule qui commence par = + - @ serait exécutée comme formule par le tableur : on la neutralise
  const q = (s: string) => `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
  return ["Date;Libellé;Catégorie;Montant", ...[...ops].sort((a, b) => a.date.localeCompare(b.date))
    .map((o) => [o.date, q(o.label), q(CATEGORIES.find((c) => c.id === o.category)?.label ?? o.category), (o.cents / 100).toFixed(2).replace(".", ",")].join(";"))].join("\r\n");
}
