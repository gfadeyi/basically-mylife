// Lecture d'un fichier de CV dans le navigateur (rien n'est envoyé à ce stade) : texte brut, ou JSON tel quel.
// pdf.js et mammoth sont chargés à la demande : ils ne pèsent sur l'appli qu'au premier import.

export const FORMATS = ".json,.pdf,.docx,.md,.markdown,.txt,application/json,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/markdown,text/plain";
const TAILLE_MAX = 10 * 1024 * 1024;

export type Lu = { json: unknown } | { texte: string };

export async function lireFichier(f: File): Promise<Lu> {
  if (f.size > TAILLE_MAX) throw new Error("Fichier trop lourd (10 Mo au maximum).");
  const ext = f.name.toLowerCase().split(".").pop();
  if (ext === "json") {
    try { return { json: JSON.parse(await f.text()) }; } catch { throw new Error("Fichier illisible : ce .json n'est pas du JSON valide."); }
  }
  if (ext === "pdf") return { texte: await textePdf(await f.arrayBuffer()) };
  if (ext === "docx") {
    const mammoth = await import("mammoth");
    return { texte: (await mammoth.extractRawText({ arrayBuffer: await f.arrayBuffer() })).value };
  }
  if (ext === "md" || ext === "markdown") return { texte: sansMarkdown(await f.text()) };
  if (ext === "txt") return { texte: await f.text() };
  throw new Error("Format non pris en charge : PDF, DOCX, Markdown, TXT ou JSON.");
}

/** Markdown -> texte : titres, gras et liens deviennent du texte simple (les puces restent). */
export const sansMarkdown = (md: string) =>
  md.replace(/^#{1,6}\s*/gm, "").replace(/(\*\*|__)(.*?)\1/g, "$2").replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1 $2");

async function textePdf(donnees: ArrayBuffer): Promise<string> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
  const tache = pdfjs.getDocument({ data: donnees });
  try { return await pagesPdf(await tache.promise); }
  finally { await tache.destroy(); } // aussi quand un PDF abîmé échoue en route : pas de worker qui traîne
}

async function pagesPdf(doc: import("pdfjs-dist").PDFDocumentProxy): Promise<string> {
  const pages: string[] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const { items } = await (await doc.getPage(n)).getTextContent();
    const lignes: { t: string; fin: number }[] = [];
    let y: number | null = null, coupe = true;
    for (const it of items) {
      if (!("str" in it)) continue;
      const iy = it.transform[5];
      // nouvelle ligne quand la hauteur change, même si pdf.js ne l'a pas marquée
      if (coupe || (y !== null && Math.abs(iy - y) > 2)) lignes.push({ t: "", fin: 0 });
      const l = lignes[lignes.length - 1];
      l.t += it.str;
      if (it.str.trim()) l.fin = Math.max(l.fin, it.transform[4] + it.width);
      coupe = it.hasEOL;
      y = iy;
    }
    // une ligne qui va jusqu'à la marge droite continue sur la suivante (paragraphe coupé par la mise en page)
    // sauf autour d'un titre (sans minuscule), après une fin de phrase, ou devant une nouvelle entrée (puce, « Libellé : », « | »)
    const pleines = lignes.filter((l) => l.t.trim()).map((l) => ({ ...l, t: l.t.trim() }));
    const marge = Math.max(0, ...pleines.map((l) => l.fin)) * 0.95;
    const titre = (t: string) => !/[a-zà-ÿ]/.test(t);
    const suite = (l: { t: string; fin: number }, apres?: { t: string }) =>
      !!apres && l.fin >= marge && !/[.:]$/.test(l.t) && !titre(l.t) && !titre(apres.t) && !/^[•▪●◦■*-]| : | \| /.test(apres.t);
    pages.push(pleines.map((l, i) => l.t + (suite(l, pleines[i + 1]) ? " " : "\n")).join(""));
  }
  return pages.join("\n");
}

/** JSON d'un autre outil (ex. PDF -> JSON) : toutes ses chaînes, dans l'ordre, forment le texte à analyser. */
export function texteDuJson(v: unknown): string {
  const out: string[] = [];
  const visiter = (x: unknown) => {
    if (typeof x === "string") out.push(x);
    else if (Array.isArray(x)) x.forEach(visiter);
    else if (x && typeof x === "object") Object.values(x).forEach(visiter);
  };
  visiter(v);
  return out.join("\n"); // une chaîne par ligne : les titres restent reconnaissables sans IA
}
