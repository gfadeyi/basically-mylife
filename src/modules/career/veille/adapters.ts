// Adaptateurs de veille. Contrat : fetch(config, http) => RawOffer[]
// `http` est un fetch compatible : celui de Tauri (sans CORS) dans le .exe, window.fetch sur le web.
export interface RawOffer {
  externalId: string;
  title: string;
  company?: string;
  url?: string;
  location?: string;
  description?: string;
  publishedAt?: string;
}
type Http = typeof fetch;

export interface Adapter {
  label: string;
  fields: { key: string; label: string; placeholder?: string; secret?: boolean }[];
  fetch(config: Record<string, string>, http: Http): Promise<RawOffer[]>;
}

const strip = (s = "") =>
  s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();
const day = (d?: string | null) => (d && !isNaN(Date.parse(d)) ? new Date(d).toISOString().slice(0, 10) : undefined);

const demo: Adapter = {
  label: "Démo (offres fictives)",
  fields: [],
  async fetch() {
    const t = new Date().toISOString().slice(0, 10);
    return [
      { externalId: "d1", title: "Alternance Développeur Full-Stack PHP / JS (H/F)", company: "Studio Nébula", location: "Paris 11e (75)", description: "Symfony, JavaScript, SQL. Rythme 3 semaines entreprise / 1 semaine école.", publishedAt: t, url: "https://example.com/offre/d1" },
      { externalId: "d2", title: "Apprenti Technicien Support IT N1/N2", company: "Groupe Atlas", location: "Nanterre (92)", description: "Helpdesk, Active Directory, déploiement de postes, GLPI.", publishedAt: t, url: "https://example.com/offre/d2" },
      { externalId: "d3", title: "Alternance Technico-commercial solutions IT", company: "NetVente Pro", location: "Saint-Denis (93)", description: "Prospection, relation client, avant-vente de solutions réseau.", publishedAt: t, url: "https://example.com/offre/d3" },
      { externalId: "d4", title: "Alternance Administrateur Systèmes et Réseaux", company: "Hexa Infra", location: "Lyon (69)", description: "Windows Server, Cisco, virtualisation.", publishedAt: t, url: "https://example.com/offre/d4" },
      { externalId: "d5", title: "Stage Développeur Senior", company: "BigCorp", location: "Paris (75)", description: "Stage 6 mois, React.", publishedAt: t, url: "https://example.com/offre/d5" },
    ];
  },
};

const rss: Adapter = {
  label: "Flux RSS (job board, alerte)",
  fields: [{ key: "url", label: "URL du flux", placeholder: "https://…/rss" }],
  async fetch({ url }, http) {
    if (!url) throw new Error("URL du flux manquante");
    const res = await http(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const xml = await res.text();
    const tag = (item: string, n: string) => item.match(new RegExp(`<${n}[^>]*>([\\s\\S]*?)</${n}>`, "i"))?.[1];
    return [...xml.matchAll(/<item[\s>][\s\S]*?<\/item>/gi)].map(([item]) => {
      const link = strip(tag(item, "link"));
      return {
        externalId: strip(tag(item, "guid")) || link,
        title: strip(tag(item, "title")) || "Sans titre",
        company: strip(tag(item, "author") ?? tag(item, "dc:creator")) || undefined,
        url: link || undefined,
        description: strip(tag(item, "description")),
        publishedAt: day(tag(item, "pubDate")),
      };
    });
  },
};

// API officielle La bonne alternance (offres d'alternance agrégées, dont France Travail).
// Clé gratuite : https://api.apprentissage.beta.gouv.fr/fr/compte/profil
// HYPOTHÈSE À VÉRIFIER avec la doc Swagger : chemin /api/job/v1/search, auth Bearer,
// paramètres latitude/longitude/radius/romes, réponse { jobs: [...] } aux champs imbriqués.
// Codes ROME par défaut : M1805 dev, M1801/M1810/I1401 systèmes-réseau-support, D1407 technico-commercial.
const labonnealternance: Adapter = {
  label: "La bonne alternance (API officielle)",
  fields: [
    { key: "token", label: "Clé d'API", secret: true },
    { key: "romes", label: "Codes ROME", placeholder: "M1805,M1801,M1810,I1401,D1407" },
    { key: "radius", label: "Rayon (km) autour de Paris", placeholder: "40" },
  ],
  async fetch({ token, romes, radius }, http) {
    if (!token) throw new Error("Clé d'API manquante");
    const q = new URLSearchParams({
      latitude: "48.8566", longitude: "2.3522", radius: radius || "40",
      romes: romes || "M1805,M1801,M1810,I1401,D1407",
    });
    const res = await http(`https://api.apprentissage.beta.gouv.fr/api/job/v1/search?${q}`, {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} ${await res.text().catch(() => "")}`.slice(0, 200));
    const data = await res.json();
    const jobs: any[] = data.jobs ?? data.results ?? [];
    return jobs.map((j) => ({
      externalId: String(j.identifier?.id ?? j.identifier?.partner_job_id ?? j.id),
      title: j.offer?.title ?? j.title ?? "Sans titre",
      company: j.workplace?.brand ?? j.workplace?.name ?? j.workplace?.legal_name,
      url: j.apply?.url ?? j.url,
      location: j.workplace?.location?.address ?? j.location?.address,
      description: [j.offer?.description, j.offer?.desired_skills?.join?.(", ")].filter(Boolean).join("\n\n"),
      publishedAt: day(j.publication?.creation),
    }));
  },
};

export const ADAPTERS: Record<string, Adapter> = { demo, rss, labonnealternance };
