// Vérifie le Markdown sans HTML et la coloration : node --experimental-strip-types scripts/check-markdown.ts
import assert from "node:assert/strict";
import { parseInline, parseMarkdown, tokenize } from "../src/core/markdown.ts";

const doc = parseMarkdown(`# VLAN
Un **VLAN** isole le *trafic* : voir [Cisco](https://cisco.com) et [piège](javascript:alert(1)).

- tag 802.1Q
- port \`trunk\`
1. créer
2. assigner
> à retenir
---
\`\`\`python
# commentaire
def f(x): return "ok" + 42
\`\`\`
`);
assert.deepEqual(doc.map((b) => b.t), ["h", "p", "ul", "ol", "quote", "hr", "code"]);
const p = doc[1] as { t: "p"; c: ReturnType<typeof parseInline> };
assert.deepEqual(p.c.filter((x) => x.t !== "text").map((x) => x.t), ["b", "i", "a"]); // lien javascript: laissé en texte
assert.ok(p.c.some((x) => x.t === "text" && x.v.includes("javascript:")));
assert.equal((doc[2] as { items: unknown[] }).items.length, 2);
const code = doc[6] as { t: "code"; lang: string; v: string };
assert.equal(code.lang, "python");
const toks = tokenize(code.v, code.lang);
assert.deepEqual(toks.filter((t) => t.k !== "txt").map((t) => `${t.k}:${t.v}`), ["com:# commentaire", "kw:def", "kw:return", 'str:"ok"', "num:42"]);
assert.equal(toks.map((t) => t.v).join(""), code.v); // rien de perdu
assert.ok(!tokenize("a = 1 # pas un commentaire en C", "c").some((t) => t.k === "com"));
assert.deepEqual(tokenize("SELECT * FROM t -- fin", "sql").map((t) => t.k), ["kw", "txt", "kw", "txt", "com"]);
assert.deepEqual(parseMarkdown("```\nnon fermé"), [{ t: "code", lang: "", v: "non fermé" }]);
console.log("check-markdown : OK");
