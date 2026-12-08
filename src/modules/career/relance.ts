// E-mail de relance pré-écrit (J+7 après l'envoi, puis après chaque relance), tiré des modèles modifiables (onglet Modèles).
// Ouvert dans ta messagerie : rien n'est envoyé seul.
import { isDesktop, openExternal } from "../../core/platform";
import type { Application } from "./types";
import { modeles } from "./data";
import { remplir } from "./suivi";

/** Première relance, ou deuxième si la candidature est déjà au statut « Relancé ». */
export async function followupEmail(a: Application): Promise<{ to: string; subject: string; body: string }> {
  const list = await modeles();
  const m = list.find((x) => x.id === (a.status === "relance" ? "defaut-1" : "defaut-0"))!;
  return { to: a.contactEmail ?? "", subject: remplir(m.subject ?? "", a), body: remplir(m.body, a) };
}

export const mailtoUrl = (m: { to: string; subject: string; body: string }) =>
  `mailto:${encodeURIComponent(m.to)}?subject=${encodeURIComponent(m.subject)}&body=${encodeURIComponent(m.body)}`;

export async function openMail(m: { to: string; subject: string; body: string }) {
  const url = mailtoUrl(m);
  if (isDesktop) await openExternal(url); // messagerie par défaut de Windows (scope opener par défaut : http, https, mailto)
  else window.location.href = url;
}

export async function openFollowupEmail(a: Application) {
  await openMail(await followupEmail(a));
}
