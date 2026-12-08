// Markdown simple -> arbre de blocs, sans HTML : rendu par <Markdown> en éléments React (aucune injection possible).
// Couvert : titres #..###, paragraphes, listes - et 1., citations >, blocs ```langage, séparateur ---, et en ligne `code`, **gras**, *italique*, [lien](https://…).

export type Inline =
  | { t: "text"; v: string }
  | { t: "code"; v: string }
  | { t: "b"; c: Inline[] }
  | { t: "i"; c: Inline[] }
  | { t: "a"; href: string; c: Inline[] };

export type Block =
  | { t: "h"; level: 1 | 2 | 3; c: Inline[] }
  | { t: "p"; c: Inline[] }
  | { t: "ul"; items: Inline[][] }
  | { t: "ol"; items: Inline[][]; start: number }
  | { t: "quote"; c: Inline[] }
  | { t: "code"; lang: string; v: string }
  | { t: "hr" };

export function parseInline(s: string): Inline[] {
  const out: Inline[] = [];
  const re = /`([^`]+)`|\*\*([^*]+)\*\*|\*([^*\s][^*]*)\*|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0;
  for (let m: RegExpExecArray | null; (m = re.exec(s)); ) {
    if (m.index > last) out.push({ t: "text", v: s.slice(last, m.index) });
    if (m[1] != null) out.push({ t: "code", v: m[1] });
    else if (m[2] != null) out.push({ t: "b", c: parseInline(m[2]) });
    else if (m[3] != null) out.push({ t: "i", c: parseInline(m[3]) });
    else if (/^(https?:|mailto:)/i.test(m[5])) out.push({ t: "a", href: m[5], c: parseInline(m[4]) });
    else out.push({ t: "text", v: m[0] }); // lien non http : laissé en texte (pas de javascript:)
    last = re.lastIndex;
  }
  if (last < s.length) out.push({ t: "text", v: s.slice(last) });
  return out;
}

export function parseMarkdown(src: string): Block[] {
  const lines = src.replace(/\r\n?/g, "\n").split("\n");
  const out: Block[] = [];
  let para: string[] = [];
  const flush = () => { if (para.length) out.push({ t: "p", c: parseInline(para.join(" ")) }); para = []; };
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    const fence = /^```\s*([\w+#-]*)\s*$/.exec(l);
    if (fence) {
      flush();
      const body: string[] = [];
      for (i++; i < lines.length && !/^```\s*$/.test(lines[i]); i++) body.push(lines[i]);
      out.push({ t: "code", lang: fence[1].toLowerCase(), v: body.join("\n") });
      continue;
    }
    const h = /^(#{1,3})\s+(.*)$/.exec(l);
    if (h) { flush(); out.push({ t: "h", level: h[1].length as 1 | 2 | 3, c: parseInline(h[2]) }); continue; }
    if (/^\s*(---|\*\*\*)\s*$/.test(l)) { flush(); out.push({ t: "hr" }); continue; }
    const li = /^\s*([-*]|\d+[.)])\s+(.*)$/.exec(l);
    if (li) {
      flush();
      const n = parseInt(li[1], 10);
      const prev = out.at(-1);
      if (prev && prev.t === (Number.isNaN(n) ? "ul" : "ol")) prev.items.push(parseInline(li[2]));
      else out.push(Number.isNaN(n) ? { t: "ul", items: [parseInline(li[2])] } : { t: "ol", items: [parseInline(li[2])], start: n });
      continue;
    }
    const q = /^>\s?(.*)$/.exec(l);
    if (q) { flush(); out.push({ t: "quote", c: parseInline(q[1]) }); continue; }
    if (!l.trim()) { flush(); continue; }
    para.push(l.trim());
  }
  flush();
  return out;
}

// ---------- Coloration du code ----------

export type Tok = { k: "kw" | "str" | "num" | "com" | "txt"; v: string };

const KW = new Set((
  "if else elif for while do return function def class const let var import from export new try catch except finally throw raise " +
  "switch case break continue default in of is not and or async await yield lambda with as pass none null true false undefined " +
  "int char float double void long short unsigned struct typedef enum include define static public private protected " +
  "select insert update delete from where join left right inner on group by order having into values create table drop alter " +
  "echo fi then esac done function param foreach"
).split(" "));

/** Découpe une ligne de code en jetons (mots-clés, chaînes, nombres, commentaires) pour la coloration. */
export function tokenize(code: string, lang = ""): Tok[] {
  // commentaires selon le langage : « # » (Python, shell…), « -- » (SQL, Lua), sinon « // » et « /* */ » (C, JS, Java…)
  const hash = /^(py|python|sh|bash|zsh|ps1|powershell|yaml|yml|r|rb|ruby|toml|conf|ini)$/.test(lang);
  const dash = /^(sql|mysql|psql|postgres|plsql|lua|hs|haskell)$/.test(lang);
  const com = hash ? String.raw`#[^\n]*` : dash ? String.raw`--[^\n]*|\/\*[\s\S]*?\*\/` : String.raw`\/\*[\s\S]*?\*\/|\/\/[^\n]*`;
  const str = String.raw`"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|` + "`(?:\\\\.|[^`\\\\])*`";
  const re = new RegExp(`(${com})|(${str})|` + String.raw`(\b\d+(?:\.\d+)?\b)|([A-Za-z_$][\w$]*)`, "g");
  const out: Tok[] = [];
  let last = 0;
  const push = (k: Tok["k"], v: string) => {
    const prev = out.at(-1);
    if (prev && prev.k === k && k === "txt") prev.v += v;
    else out.push({ k, v });
  };
  for (let m: RegExpExecArray | null; (m = re.exec(code)); ) {
    if (m.index > last) push("txt", code.slice(last, m.index));
    if (m[1]) push("com", m[1]);
    else if (m[2]) push("str", m[2]);
    else if (m[3]) push("num", m[3]);
    else push(KW.has(m[4].toLowerCase()) ? "kw" : "txt", m[4]);
    last = re.lastIndex;
  }
  if (last < code.length) push("txt", code.slice(last));
  return out;
}
