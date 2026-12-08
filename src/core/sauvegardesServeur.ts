// Sauvegardes prises chaque nuit par le serveur (supabase/entretien.sql) : lecture seule, chacun ne voit que les siennes.
import { supabase } from "./supabase";
import type { Sauvegarde } from "./donnees";

export interface SauvegardeServeur { jour: string; lignes: number; taille: number }

/** Les 7 derniers jours, les plus récents d'abord ; « absente » si entretien.sql n'a pas été exécuté sur le serveur. */
export async function listerSauvegardesServeur(): Promise<SauvegardeServeur[] | "absente"> {
  if (!supabase) return [];
  const { data, error } = await supabase.from("sauvegardes_serveur").select("jour,lignes,taille").order("jour", { ascending: false });
  if (error) {
    if (/PGRST205|42P01|does not exist|schema cache/i.test(`${error.code} ${error.message}`)) return "absente";
    throw error;
  }
  return data as SauvegardeServeur[];
}

/** Contenu d'une sauvegarde du serveur, au même format qu'une sauvegarde locale (récupérer, télécharger). */
export async function lireSauvegardeServeur(s: SauvegardeServeur): Promise<Sauvegarde> {
  if (!supabase) throw new Error("Cloud non configuré");
  const { data, error } = await supabase.from("sauvegardes_serveur").select("donnees").eq("jour", s.jour).single();
  if (error) throw error;
  const d = (data as { donnees: { exportedAt?: number } }).donnees;
  return { day: s.jour, at: d.exportedAt ?? Date.parse(s.jour), size: s.taille, rows: s.lignes, json: JSON.stringify(d) };
}
