// Amis et partage des totaux de la semaine (tables amis / partages, voir supabase/social.sql).
import { useCallback, useEffect, useRef, useState } from "react";
import { alive, onLocalChange } from "./db";
import { supabase } from "./supabase";
import { todayKey } from "./platform";
import { semaineIso, statsSemaine, type Metrique, type Stats } from "./stats";

/** Totaux de la semaine calculés sur cet appareil (tables synchronisées : le même résultat partout). */
export async function mesStats(jour = todayKey()): Promise<Stats> {
  const [seances, pomodoros, todos, habitudes] = await Promise.all([
    alive<{ day: string; endedAt?: number }>("sport_logs").toArray(),
    alive<{ day: string; minutes: number }>("ecole_pomodoro").toArray(),
    alive<{ done: 0 | 1; doneAt?: number }>("todos").toArray(),
    alive<{ day: string }>("prod_habitudes_log").toArray(),
  ]);
  return statsSemaine({ seances, pomodoros, todos, habitudes }, jour);
}

let enCours: Promise<unknown> = Promise.resolve(); // dernier envoi : l'arrêt du partage l'attend avant d'effacer

/** Publie les totaux de la semaine (une seule ligne : les semaines passées sont effacées). Lève une erreur en cas d'échec. */
export function publier(userId: string, encore: () => boolean = () => true): Promise<void> {
  const envoi = (async () => {
    if (!supabase) return;
    const jour = todayKey(), semaine = semaineIso(jour);
    const stats = await mesStats(jour);
    if (!encore()) return; // partage coupé pendant le calcul
    const { error } = await supabase.from("partages").upsert({ user_id: userId, semaine, stats, updated_at: new Date().toISOString() });
    if (error) throw new Error(error.message);
    await supabase.from("partages").delete().eq("user_id", userId).neq("semaine", semaine);
  })();
  enCours = envoi.catch(() => {});
  return envoi;
}
/** Arrêt du partage (après avoir coupé la publication automatique) : tout ce qui a été publié est effacé. */
export async function retirerPartage(userId: string): Promise<boolean> {
  if (!supabase) return true;
  await enCours; // un envoi parti juste avant ne doit pas recréer la ligne après l'effacement
  const { error } = await supabase.from("partages").delete().eq("user_id", userId);
  return !error;
}

/** Tant que le partage est activé : publie à l'ouverture puis 30 s après chaque modification locale. */
export function usePartageAuto(userId: string | undefined, actif: boolean) {
  useEffect(() => {
    if (!userId || !actif) return;
    let t: ReturnType<typeof setTimeout> | undefined;
    let vivant = true;
    const envoyer = () => { void publier(userId, () => vivant).catch(() => { /* hors ligne : la prochaine modification renverra */ }); };
    envoyer();
    const off = onLocalChange(() => { clearTimeout(t); t = setTimeout(envoyer, 30_000); });
    return () => { vivant = false; off(); clearTimeout(t); };
  }, [userId, actif]);
}

export interface Personne { id: string; nom: string }
export interface Lien { de: string; vers: string; accepte: boolean }
export interface Social {
  code: string;
  amis: Personne[];
  recues: Personne[];
  envoyees: Personne[];
  partages: { id: string; stats: Partial<Stats> }[];
  defis: Defi[];
}
export interface Defi {
  id: string; titre: string; metrique: Metrique; objectif: number; createur: string;
  /** valeur null : ce participant ne partage pas ses totaux */
  participants: { id: string; nom: string; valeur: number | null }[];
}

/** Amis, demandes et totaux de la semaine des amis qui partagent. null : pas encore lu (ou erreur dans `erreur`). */
export function useSocial(userId: string | undefined) {
  const [s, setS] = useState<Social | null>(null);
  const [erreur, setErreur] = useState("");
  const demande = useRef(0);
  useEffect(() => { setS(null); setErreur(""); }, [userId]); // autre compte : rien de l'ancien
  const charger = useCallback(async () => {
    if (!supabase || !userId) return;
    const n = ++demande.current;
    const [moi, liens, profils, parts] = await Promise.all([
      supabase.from("profiles").select("code_ami").eq("user_id", userId).maybeSingle(),
      supabase.from("amis").select("de, vers, accepte"),
      supabase.from("profiles").select("user_id, display_name"),
      supabase.from("partages").select("user_id, stats").eq("semaine", semaineIso(todayKey())),
    ]);
    // défis de la semaine (la règle d'accès ne renvoie que ceux où l'on participe) et leur progression
    const d = await supabase.from("defis").select("id, titre, metrique, objectif, createur").eq("semaine", semaineIso(todayKey())).order("created_at");
    let errDefi: { code?: string; message: string } | null = null;
    const defis: Defi[] = await Promise.all(((d.data ?? []) as Omit<Defi, "participants">[]).map(async (x) => {
      const { data, error } = await supabase!.rpc("progression_defi", { p_defi: x.id });
      if (error) errDefi = error;
      return { ...x, participants: ((data ?? []) as { user_id: string; nom: string; valeur: number | null }[])
        .map((p) => ({ id: p.user_id, nom: p.nom, valeur: p.valeur === null ? null : Number(p.valeur) })) };
    }));
    if (n !== demande.current) return; // réponse dépassée (autre compte ou rechargement plus récent)
    const err = moi.error ?? liens.error ?? profils.error ?? parts.error ?? d.error ?? errDefi;
    if (err) { setErreur(/code_ami|amis|partages|defis|progression_defi|PGRST202|PGRST205|42P01|42703|42883/.test(`${err.code} ${err.message}`) ? "Le social n'est pas encore installé sur le serveur (supabase/social.sql)." : "Lecture impossible : vérifie la connexion."); return; }
    const noms = new Map((profils.data ?? []).map((p: { user_id: string; display_name: string }) => [p.user_id, p.display_name || "Sans nom"]));
    const p = (id: string): Personne => ({ id, nom: noms.get(id) ?? "Sans nom" });
    const l = (liens.data ?? []) as Lien[];
    setErreur("");
    setS({
      code: moi.data?.code_ami ?? "",
      amis: l.filter((x) => x.accepte).map((x) => p(x.de === userId ? x.vers : x.de)),
      recues: l.filter((x) => !x.accepte && x.vers === userId).map((x) => p(x.de)),
      envoyees: l.filter((x) => !x.accepte && x.de === userId).map((x) => p(x.vers)),
      partages: (parts.data ?? []).map((x: { user_id: string; stats: Partial<Stats> }) => ({ id: x.user_id, stats: x.stats })),
      defis,
    });
  }, [userId]);
  useEffect(() => { void charger(); }, [charger]);
  return { social: s, erreur, recharger: charger };
}

const REPONSES: Record<string, string> = {
  envoye: "Demande envoyée : elle apparaîtra chez ton ami, qui doit l'accepter.",
  accepte: "Vous êtes maintenant amis.",
  deja: "Déjà ami ou demande déjà envoyée.",
  introuvable: "Aucun compte avec ce code.",
};
export async function demanderAmi(code: string): Promise<{ ok: boolean; t: string }> {
  if (!supabase) return { ok: false, t: "Connecte-toi d'abord." };
  const { data, error } = await supabase.rpc("demander_ami", { p_code: code });
  if (error) return { ok: false, t: "Envoi impossible : vérifie la connexion." };
  return { ok: data === "envoye" || data === "accepte", t: REPONSES[String(data)] ?? "Réponse inattendue." };
}
export async function accepterAmi(de: string, moi: string) {
  return !(await supabase!.from("amis").update({ accepte: true }).eq("de", de).eq("vers", moi)).error;
}
/** Refuser une demande, l'annuler ou retirer un ami : la ligne disparaît (dans un sens ou dans l'autre). */
export async function retirerLien(autre: string, moi: string) {
  if (![autre, moi].every((x) => /^[0-9a-f-]{36}$/i.test(x))) return false; // insérés dans un filtre : uniquement des uuid
  return !(await supabase!.from("amis").delete().or(`and(de.eq.${moi},vers.eq.${autre}),and(de.eq.${autre},vers.eq.${moi})`)).error;
}

/** Crée un défi pour la semaine en cours et y inscrit le créateur et les amis choisis (tout ou rien). */
export async function creerDefi(uid: string, d: { titre: string; metrique: Metrique; objectif: number; amis: string[] }): Promise<boolean> {
  if (!supabase) return false;
  const { data, error } = await supabase.from("defis")
    .insert({ createur: uid, titre: d.titre.trim().slice(0, 60), metrique: d.metrique, objectif: d.objectif, semaine: semaineIso(todayKey()) })
    .select("id").single();
  if (error || !data) return false;
  const { error: e2 } = await supabase.from("defi_participants").insert([uid, ...d.amis].map((user_id) => ({ defi_id: data.id, user_id })));
  if (e2) { await supabase.from("defis").delete().eq("id", data.id); return false; }
  return true;
}
/** Le créateur supprime le défi ; un participant le quitte. */
export async function finirDefi(d: Defi, uid: string): Promise<boolean> {
  const r = d.createur === uid ? await supabase!.from("defis").delete().eq("id", d.id)
    : await supabase!.from("defi_participants").delete().eq("defi_id", d.id).eq("user_id", uid);
  return !r.error;
}

