// Lance la veille : interroge chaque source active, classe les offres et les enregistre.
// Les offres déjà connues gardent leur statut (sauvegardée, ignorée…).
import { alive, patch, save } from "../../../core/db";
import * as platform from "../../../core/platform";
import { ADAPTERS } from "./adapters";
import { classifyOffer } from "../classify";
import { T } from "../data";
import type { JobOffer, JobSource } from "../types";

// Sur le web, les API sans en-têtes CORS échouent : passer par le .exe ou une Edge Function (voir README).
// Si le socle expose un fetch Tauri sans CORS (plugin http), il est utilisé automatiquement.
function getHttp(): typeof fetch {
  const custom = (platform as Record<string, unknown>).httpFetch;
  return typeof custom === "function" ? (custom as typeof fetch) : fetch.bind(window);
}

export interface RunResult { source: string; fetched: number; added: number; error?: string }

export async function runVeille(): Promise<RunResult[]> {
  const http = getHttp();
  const sources = (await alive<JobSource>(T.sources).toArray()).filter((s) => s.enabled);
  const known = new Set((await alive<JobOffer>(T.offers).toArray()).map((o) => o.id));
  const results: RunResult[] = [];

  for (const s of sources) {
    const adapter = ADAPTERS[s.adapter];
    try {
      if (!adapter) throw new Error(`Adaptateur inconnu : ${s.adapter}`);
      const raw = await adapter.fetch(s.config ?? {}, http);
      let added = 0;
      for (const r of raw) {
        const id = `${s.id}:${r.externalId}`;
        if (known.has(id)) continue;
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
