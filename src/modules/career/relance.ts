// E-mail de relance pré-écrit (J+7 après l'envoi, puis après chaque relance). Ouvert dans ta messagerie : rien n'est envoyé seul.
import { isDesktop, openExternal } from "../../core/platform";
import type { Application } from "./types";

const fr = (iso?: string) => (iso ? new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "long" }) : "");

export function followupEmail(a: Application): { to: string; subject: string; body: string } {
  const second = a.status === "relance";
  const hello = a.contactName ? `Bonjour ${a.contactName.replace(/\s*\(.*\)$/, "")},` : "Bonjour,";
  const sent = a.appliedAt ? ` le ${fr(a.appliedAt)}` : "";
  const what = a.kind === "spontanee" ? "ma candidature spontanée en alternance" : `ma candidature au poste de ${a.position} en alternance`;
  const body = second
    ? `${hello}

Je reviens vers vous au sujet de ${what} chez ${a.company}. Je reste très intéressé et disponible pour un échange, même court, à votre convenance.

Si le poste a déjà été pourvu, je vous serais reconnaissant de me le faire savoir.

Bien cordialement,`
    : `${hello}

Je me permets de revenir vers vous concernant ${what}, envoyée${sent}.

Toujours motivé par ${a.company}, je reste disponible pour un échange afin de vous présenter mon parcours : Bachelor Informatique à l'ESGI Paris, rythme 2 jours école / 3 jours entreprise, disponible immédiatement.

Je vous remercie pour votre retour et vous souhaite une bonne journée.

Bien cordialement,`;
  return { to: a.contactEmail ?? "", subject: `${second ? "Nouvelle relance" : "Relance"} : candidature en alternance – ${a.position}`, body };
}

export async function openFollowupEmail(a: Application) {
  const m = followupEmail(a);
  const url = `mailto:${encodeURIComponent(m.to)}?subject=${encodeURIComponent(m.subject)}&body=${encodeURIComponent(m.body)}`;
  if (isDesktop) await openExternal(url); // messagerie par défaut de Windows (scope opener par défaut : http, https, mailto)
  else window.location.href = url;
}
