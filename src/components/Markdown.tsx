import { Fragment } from "react";
import { parseMarkdown, tokenize, type Inline } from "../core/markdown";
import { isDesktop, openExternal } from "../core/platform";

const TOK: Record<string, string> = { kw: "text-violet", str: "text-lime", num: "text-amber", com: "text-muted italic", txt: "" };

function Inl({ c }: { c: Inline[] }) {
  return (
    <>
      {c.map((x, i) => {
        switch (x.t) {
          case "text": return <Fragment key={i}>{x.v}</Fragment>;
          case "code": return <code key={i} className="rounded bg-panel-2 px-1 py-0.5 font-mono text-[0.9em]">{x.v}</code>;
          case "b": return <strong key={i}><Inl c={x.c} /></strong>;
          case "i": return <em key={i}><Inl c={x.c} /></em>;
          case "a": return (
            // dans le .exe, ouvert dans le navigateur du système comme les autres liens de l'appli
            <a key={i} href={x.href} target="_blank" rel="noopener noreferrer" className="text-[var(--accent)] underline underline-offset-2"
              onClick={(e) => { if (isDesktop) { e.preventDefault(); void openExternal(x.href); } }}><Inl c={x.c} /></a>
          );
        }
      })}
    </>
  );
}

/** Rendu Markdown sans HTML brut : tout passe par des éléments React (pas d'injection possible). */
export function Markdown({ text }: { text: string }) {
  return (
    <div className="flex flex-col gap-3 leading-relaxed">
      {parseMarkdown(text).map((b, i) => {
        switch (b.t) {
          case "h": {
            const H = (["h2", "h3", "h4"] as const)[b.level - 1];
            return <H key={i} className={["text-xl font-semibold", "text-lg font-semibold", "font-semibold"][b.level - 1]}><Inl c={b.c} /></H>;
          }
          case "p": return <p key={i}><Inl c={b.c} /></p>;
          case "ul": return <ul key={i} className="flex list-disc flex-col gap-1 pl-5">{b.items.map((it, k) => <li key={k}><Inl c={it} /></li>)}</ul>;
          case "ol": return <ol key={i} start={b.start} className="flex list-decimal flex-col gap-1 pl-5">{b.items.map((it, k) => <li key={k}><Inl c={it} /></li>)}</ol>;
          case "quote": return <blockquote key={i} className="border-l-2 border-[var(--accent)] pl-3 text-muted"><Inl c={b.c} /></blockquote>;
          case "hr": return <hr key={i} className="border-line" />;
          case "code": return (
            <figure key={i} className="overflow-hidden rounded-lg border border-line bg-ink">
              {b.lang && <figcaption className="border-b border-line px-3 py-1 text-xs text-muted">{b.lang}</figcaption>}
              <pre tabIndex={0} className="overflow-x-auto p-3 font-mono text-sm leading-snug"><code>
                {tokenize(b.v, b.lang).map((t, k) => (TOK[t.k] ? <span key={k} className={TOK[t.k]}>{t.v}</span> : <Fragment key={k}>{t.v}</Fragment>))}
              </code></pre>
            </figure>
          );
        }
      })}
    </div>
  );
}
