// Correspondance CV <-> offre, calculée en local (sans IA) : part des compétences demandées par l'offre
// qui figurent réellement dans ton CV modèle (Mon CV). Sert à trier les offres et à voir ce qui manque.
import { faits, type ModeleCv } from "./cv-canva/modele.ts";
import { normalize } from "./classify.ts";

/** Compétence affichée -> variantes cherchées (sans accents, minuscules). */
const SKILLS: Record<string, string[]> = {
  "Support utilisateurs": ["support utilisateur", "assistance utilisateur", "helpdesk", "help desk", "service desk", "support n1", "niveau 1", "n1"],
  "Diagnostic / incidents": ["diagnostic", "incident", "resolution", "depannage", "ticket"],
  "Windows": ["windows"],
  "Linux": ["linux", "debian", "ubuntu"],
  "Active Directory": ["active directory", "ad ds"],
  "GPO": ["gpo", "strategie de groupe"],
  "PowerShell": ["powershell"],
  "Réseaux / Cisco": ["cisco", "vlan", "routage", "switch", "commutation"],
  "TCP/IP, DHCP, DNS": ["tcp/ip", "dhcp", "dns", "adressage ip"],
  "Maintenance matérielle": ["maintenance", "materiel", "hardware", "poste de travail", "postes de travail"],
  "Sécurité": ["securite", "cybersecurite", "osint"],
  "PHP": ["php"],
  "SQL / MySQL": ["sql", "mysql"],
  "HTML / CSS": ["html", "css"],
  "JavaScript": ["javascript", " js "],
  "C": ["langage c"],
  "Git": ["git", "github", "gitlab"],
  "Go": ["golang", " go "],
  "Figma": ["figma"],
  "Pack Office": ["pack office", "excel", "word", "powerpoint", "office 365", "microsoft 365", "m365"],
  "Anglais": ["anglais", "english"],
  "Relation client": ["relation client", "conseil client", "accueil", "service client", "satisfaction client"],
  "Vente / commerce": ["vente", "commercial", "vendeur", "encaissement", "merchandising"],
  "Téléphone / SLA": ["telephone", "telephonique", "sla", "hotline"],
  // Demandés souvent mais absents du CV : apparaissent dans « manquants »
  "GLPI": ["glpi"],
  "Virtualisation": ["virtualisation", "vmware", "hyper-v", "proxmox"],
  "Windows Server": ["windows server"],
  "Azure / cloud": ["azure", "aws", "cloud", "intune", "entra"],
  "React / Vue / Angular": ["react", "vue.js", "vuejs", "angular"],
  "Symfony / Laravel": ["symfony", "laravel"],
  "TypeScript": ["typescript"],
  "Node.js": ["node.js", "nodejs"],
  "Python": ["python"],
  "Java": [" java "],
  "Docker": ["docker", "kubernetes"],
  "CRM": ["crm", "salesforce", "hubspot"],
  "Prospection": ["prospection", "prospecter", "phoning"],
  "Négociation": ["negociation", "negocier"],
  "Permis B": ["permis b", "vehicule"],
};

const textes = new WeakMap<ModeleCv, string>(); // un texte par modèle, pas un par offre
const texteCv = (m: ModeleCv) => {
  let t = textes.get(m);
  if (t === undefined) textes.set(m, (t = ` ${normalize([m.titre, m.accroche, ...m.competences, faits(m)].join(" ")).replace(/\s+/g, " ")} `));
  return t;
};
const has = (text: string, variants: string[]) => variants.some((v) => text.includes(v));

export interface CvMatch { score: number | null; covered: string[]; missing: string[] }

/** Sans CV modèle : pas de score (null). */
export function cvMatch(o: { title?: string; description?: string }, m: ModeleCv | null): CvMatch {
  if (!m) return { score: null, covered: [], missing: [] };
  const CV = texteCv(m);
  const text = ` ${normalize(`${o.title ?? ""} ${o.description ?? ""}`).replace(/[,.;:()\n]/g, " ").replace(/\s+/g, " ")} `;
  const covered: string[] = [], missing: string[] = [];
  for (const [label, variants] of Object.entries(SKILLS)) {
    if (!has(text, variants)) continue;
    (has(CV, variants) ? covered : missing).push(label);
  }
  const total = covered.length + missing.length;
  return { score: total ? Math.round((covered.length / total) * 100) : null, covered, missing };
}

/** Pertinence 0-100 d'une offre : moitié classement de la veille (profil, IDF, alternance), moitié correspondance avec le CV. */
export function pertinence(o: { score: number; title?: string; description?: string }, m: ModeleCv | null): number {
  const cv = cvMatch(o, m).score;
  return cv === null ? o.score : Math.round((o.score + cv) / 2);
}
