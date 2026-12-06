// Classement automatique d'une offre : profil (Dev / Réseau-Support / Technico-co), score et zone IDF.
import { PROFILE_LIST, type ProfileId } from "./profiles.ts";

export const normalize = (s = "") =>
  s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

const IDF_DEPTS = ["75", "77", "78", "91", "92", "93", "94", "95"];
const IDF_WORDS = ["paris", "ile-de-france", "ile de france", "idf", "hauts-de-seine", "seine-saint-denis",
  "val-de-marne", "essonne", "yvelines", "seine-et-marne", "val-d'oise", "la defense", "boulogne",
  "nanterre", "saint-denis", "montreuil", "issy", "levallois", "courbevoie", "puteaux", "versailles",
  "creteil", "evry", "cergy", "massy", "rueil"];
const ALTERNANCE_WORDS = ["alternance", "alternant", "apprenti", "apprentissage", "contrat pro", "professionnalisation"];
const EXCLUDE_WORDS = ["stage", "stagiaire", "cdi", "senior", "confirme", "5 ans", "lead"];

// Hypothèse : un mot-clé dans le titre pèse 3x plus que dans la description.
function countMatches(keywords: string[], title: string, body: string) {
  const matched: string[] = [];
  let points = 0;
  for (const k of keywords) {
    const re = new RegExp(`(^|[^a-z0-9])${k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9]|$)`);
    if (re.test(title)) { matched.push(k); points += 3; }
    else if (re.test(body)) { matched.push(k); points += 1; }
  }
  return { matched, points };
}

export function isInIdf(location?: string) {
  const l = normalize(location);
  if (!l) return false;
  if (IDF_WORDS.some((w) => l.includes(w))) return true;
  return IDF_DEPTS.some((d) => new RegExp(`(^|\\D)${d}(\\d{3})?(\\D|$)`).test(l));
}

export function classifyOffer(o: { title: string; description?: string; company?: string; location?: string }) {
  const title = normalize(o.title);
  const body = normalize(`${o.company ?? ""} ${o.description ?? ""}`);

  let best: { id: ProfileId; points: number; matched: string[] } | undefined;
  for (const p of PROFILE_LIST) {
    const { matched, points } = countMatches(p.keywords, title, body);
    if (points > 0 && (!best || points > best.points)) best = { id: p.id, points, matched };
  }

  // sans lieu (flux RSS, texte collé), on cherche la ville / le département dans le titre et la description
  const inIdf = o.location ? isInIdf(o.location) : isInIdf(`${o.title} ${o.description ?? ""}`);
  const isAlternance = ALTERNANCE_WORDS.some((w) => title.includes(w) || body.includes(w));
  const excluded = EXCLUDE_WORDS.filter((w) => title.includes(w)).length;

  const score = Math.max(0, Math.min(100,
    (best?.points ?? 0) * 6 + (inIdf ? 25 : 0) + (isAlternance ? 20 : 0) - excluded * 30));

  return { profile: best?.id, matchedKeywords: best?.matched ?? [], score, inIdf, isAlternance };
}
