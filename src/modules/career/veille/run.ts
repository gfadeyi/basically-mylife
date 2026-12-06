// Lance la veille : interroge chaque source active, classe les offres et les enregistre.
// Les offres déjà connues gardent leur statut (sauvegardée, ignorée…).
import { alive, patch, save } from "../../../core/db";
import * as platform from "../../../core/platform";
import { supabase } from "../../../core/supabase";
import { ADAPTERS } from "./adapters";
import { classifyOffer } from "../classify";
import { offerId } from "../offerId";
import { T } from "../data";
import type { JobOffer, JobSource } from "../types";

// Sur le web, les API sans en-têtes CORS échouent : passer par le .exe ou une Edge Function (voir README).
// Si le socle expose un fetch Tauri sans CORS (plugin http), il est utilisé automatiquement.
function getHttp(): typeof fetch {
  const custom = (platform as Record<string, unknown>).httpFetch;
  return typeof custom === "function" ? (custom as typeof fetch) : fetch.bind(window);
}

export interface RunResult { source: string; fetched: number; added: number; error?: string }

/**
 * Sur le web avec la synchro active, la veille tourne côté serveur (fonction Supabase « veille », sans CORS) ;
 * les offres arrivent ensuite par la synchro. Dans le .exe ou sans Supabase, elle tourne ici.
 * Dans tous les cas, la fonction planifiée (supabase/cron.sql) la relance seule deux fois par jour.
 */
export async function runVeille(): Promise<RunResult[]> {
  if (supabase && !platform.isDesktop) {
    const { data: { session } } = await supabase.auth.getSession();
    if (session) {
      const { data, error } = await supabase.functions.invoke<{ results: RunResult[] }>("veille", { body: {} });
      if (error) throw error;
      return data?.results ?? [];
    }
  }
  return runVeilleLocale();
}

export async function runVeilleLocale(): Promise<RunResult[]> {
  const http = getHttp();
  const sources = (await alive<JobSource>(T.sources).toArray()).filter((s) => s.enabled);
  const offers = await alive<JobOffer>(T.offers).toArray();
  // ids + anciennes clés « source:externe » (offres enregistrées avant le passage aux UUID)
  const known = new Set(offers.flatMap((o) => [o.id, `${o.sourceId}:${o.externalId}`]));
  const results: RunResult[] = [];

  for (const s of sources) {
    const adapter = ADAPTERS[s.adapter];
    try {
      if (!adapter) throw new Error(`Adaptateur inconnu : ${s.adapter}`);
      const raw = await adapter.fetch(s.config ?? {}, http);
      let added = 0;
      for (const r of raw) {
        const id = await offerId(s.id, r.externalId);
        if (known.has(id) || known.has(`${s.id}:${r.externalId}`)) continue;
        const c = classifyOffer(r);
        await save<JobOffer>(T.offers, {
          id, sourceId: s.id, ...r,
          profile: c.profile, matchedKeywords: c.matchedKeywords, score: c.score, inIdf: c.inIdf,
          status: "new", fetchedAt: new Date().toISOString(),
        });
        known.add(id);
        added++;
      }
      await patch<JobSource>(T.sources, s.id, { lastRunAt: new Date().toISOString(), lastError: undefined });
      results.push({ source: s.name, fetched: raw.length, added });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      await patch<JobSource>(T.sources, s.id, { lastRunAt: new Date().toISOString(), lastError: msg });
      results.push({ source: s.name, fetched: 0, added: 0, error: msg });
    }
  }
  return results;
}

export const addSource = (name: string, adapter: string, config: Record<string, string> = {}) =>
  save<JobSource>(T.sources, { id: crypto.randomUUID(), name, adapter, config, enabled: true });

const AUTO_EVERY_MS = 4 * 3600_000;
let autoStarted = false;

/**
 * Recherche automatique à l'ouverture de l'app (une fois par session) si la dernière date de plus de 4 h.
 * Complète le cron serveur : dans le .exe sans Supabase, c'est elle qui fait la veille.
 */
export async function autoVeille(): Promise<RunResult[] | null> {
  if (autoStarted) return null;
  autoStarted = true;
  const sources = (await alive<JobSource>(T.sources).toArray()).filter((s) => s.enabled && s.adapter !== "demo");
  if (!sources.length) return null;
  const last = Math.min(...sources.map((s) => (s.lastRunAt ? Date.parse(s.lastRunAt) : 0)));
  if (Date.now() - last < AUTO_EVERY_MS) return null;
  return runVeille().catch(() => null);
}
