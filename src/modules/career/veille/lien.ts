// Récupère une offre à partir de son lien (Indeed, Welcome to the Jungle, LinkedIn, HelloWork, site d'entreprise…).
// 1. JSON-LD schema.org « JobPosting » (présent sur la plupart des job boards, c'est ce que lit Google Jobs)
// 2. sinon balises Open Graph (og:title, og:description) + texte de la page.
// Code pur, sans dépendance : tourne dans l'app (.exe) et dans la fonction Supabase « offre-lien ».
import type { RawOffer } from "./adapters.ts";

type Http = typeof fetch;
const MAX_DESC = 12000;

const decode = (s = "") =>
  s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&nbsp;|&#160;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#0?39;|&apos;|&#x27;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)));

/** HTML -> texte lisible (garde les retours à la ligne des paragraphes et listes). */
export const htmlToText = (html = "") =>
  decode(
    html.replace(/<(script|style|noscript|svg|head|nav|footer|header)[\s\S]*?<\/\1>/gi, " ")
      .replace(/<li[^>]*>/gi, "\n- ")
      .replace(/<(br|\/p|\/div|\/h\d|\/li|\/ul|\/tr)[^>]*>/gi, "\n")
      .replace(/<[^>]+>/g, " "),
  ).replace(/[ \t\r\f\v]+/g, " ").replace(/ *\n */g, "\n").replace(/\n{3,}/g, "\n\n").trim();

const meta = (html: string, name: string) => {
  const re = new RegExp(`<meta[^>]+(?:property|name)=["']${name}["'][^>]*>`, "i");
  return decode(html.match(re)?.[0].match(/content=["']([^"']*)["']/i)?.[1] ?? "").trim() || undefined;
};

const str = (v: unknown): string | undefined =>
  typeof v === "string" ? v.trim() || undefined : Array.isArray(v) ? str(v[0]) : undefined;

function location(loc: unknown): string | undefined {
  const l = (Array.isArray(loc) ? loc[0] : loc) as { address?: unknown } | undefined;
  const a = l?.address as Record<string, unknown> | string | undefined;
  if (!a) return undefined;
  if (typeof a === "string") return a;
  return [a.addressLocality, a.postalCode, a.addressRegion].map(str).filter(Boolean).join(" ") || undefined;
}

/** Cherche un JobPosting dans les blocs JSON-LD (gère @graph et les tableaux). */
function findJobPosting(html: string): Record<string, unknown> | undefined {
  const blocks = [...html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)];
  const visit = (n: unknown): Record<string, unknown> | undefined => {
    if (!n || typeof n !== "object") return undefined;
    if (Array.isArray(n)) { for (const x of n) { const r = visit(x); if (r) return r; } return undefined; }
    const o = n as Record<string, unknown>;
    const type = o["@type"];
    if (type === "JobPosting" || (Array.isArray(type) && type.includes("JobPosting"))) return o;
    return visit(o["@graph"]);
  };
  for (const [, raw] of blocks) {
    try { const r = visit(JSON.parse(decode(raw.trim()))); if (r) return r; } catch { /* bloc illisible : suivant */ }
  }
  return undefined;
}

/** Transforme le HTML d'une page d'offre en offre brute. */
export function parseOfferPage(html: string, url: string): RawOffer {
  const jp = findJobPosting(html);
  if (jp) {
    const org = jp.hiringOrganization as Record<string, unknown> | string | undefined;
    return {
      externalId: url,
      url,
      title: htmlToText(str(jp.title)) || meta(html, "og:title") || "Offre sans titre",
      company: typeof org === "string" ? org : str(org?.name),
      location: location(jp.jobLocation),
      description: htmlToText(str(jp.description)).slice(0, MAX_DESC),
      publishedAt: str(jp.datePosted)?.slice(0, 10),
    };
  }
  const title = meta(html, "og:title") ?? htmlToText(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]);
  const body = htmlToText(html.match(/<main[\s\S]*<\/main>/i)?.[0] ?? html.match(/<body[\s\S]*<\/body>/i)?.[0] ?? html);
  return {
    externalId: url,
    url,
    title: title || "Offre sans titre",
    company: meta(html, "og:site_name"),
    description: [meta(html, "og:description"), body].filter(Boolean).join("\n\n").slice(0, MAX_DESC),
  };
}

/** Normalise le lien (retire les paramètres de pistage) pour que la même offre donne le même identifiant. */
export function cleanUrl(input: string): string {
  const u = new URL(input.trim());
  for (const k of [...u.searchParams.keys()]) if (/^(utm_|ref|trk|from|tracking|src|xtor)/i.test(k)) u.searchParams.delete(k);
  u.hash = "";
  return u.toString();
}

export async function fetchOfferFromUrl(input: string, http: Http = fetch): Promise<RawOffer> {
  const url = cleanUrl(input);
  if (!/^https?:$/.test(new URL(url).protocol)) throw new Error("Lien http(s) attendu");
  const res = await http(url, {
    headers: {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
      "Accept": "text/html,application/xhtml+xml",
      "Accept-Language": "fr-FR,fr;q=0.9",
    },
    redirect: "follow",
  });
  if (!res.ok) throw new Error(`Le site a répondu ${res.status} : colle le texte de l'offre à la place.`);
  const offer = parseOfferPage(await res.text(), url);
  if ((offer.description ?? "").length < 200)
    throw new Error("Page lue mais description introuvable (site protégé ?) : colle le texte de l'offre à la place.");
  return offer;
}
