// Prochains passages Île-de-France (API PRIM, format SIRI Lite). Pur, testé par scripts/check-infos.ts.

export const PRIM_URL = "https://prim.iledefrance-mobilites.fr/marketplace/stop-monitoring";

/** « 473921 », « STIF:StopArea:SP:473921: » ou « STIF:StopPoint:Q:22101: » -> référence PRIM ; null si illisible. */
export function reference(saisie: string): string | null {
  const t = saisie.trim();
  if (/^\d{3,8}$/.test(t)) return `STIF:StopArea:SP:${t}:`;
  if (/^STIF:(StopArea:SP|StopPoint:Q):\d{3,8}:$/.test(t)) return t;
  return null;
}

export const urlPassages = (ref: string) => `${PRIM_URL}?MonitoringRef=${encodeURIComponent(ref)}`;

export interface Passage { ligne: string; destination: string; minutes: number; heure: string; statut?: string }

type V = { value?: string }[] | { value?: string } | undefined;
const val = (x: V) => (Array.isArray(x) ? x[0]?.value : x?.value) ?? "";

/** Réponse SIRI -> passages à venir triés (les 8 premiers), en minutes depuis `now`. */
export function lirePassages(j: unknown, now = Date.now()): Passage[] {
  const visits = (j as { Siri?: { ServiceDelivery?: { StopMonitoringDelivery?: { MonitoredStopVisit?: unknown[] }[] } } })
    ?.Siri?.ServiceDelivery?.StopMonitoringDelivery?.[0]?.MonitoredStopVisit;
  if (!Array.isArray(visits)) throw new Error("Réponse inattendue");
  const out: Passage[] = [];
  for (const v of visits as { MonitoredVehicleJourney?: Record<string, unknown> }[]) {
    const mvj = v.MonitoredVehicleJourney ?? {};
    const call = (mvj.MonitoredCall ?? {}) as Record<string, string>;
    const quand = call.ExpectedDepartureTime ?? call.ExpectedArrivalTime ?? call.AimedDepartureTime ?? call.AimedArrivalTime;
    const t = quand ? Date.parse(quand) : NaN;
    if (Number.isNaN(t)) continue;
    const minutes = Math.floor((t - now) / 60_000);
    if (minutes < 0) continue;
    const ligneRef = val(mvj.LineRef as V);
    out.push({
      ligne: val(mvj.PublishedLineName as V) || ligneRef.replace(/^STIF:Line::|:$/g, "") || "?",
      destination: val(mvj.DestinationName as V) || val(mvj.DirectionName as V) || "—",
      minutes,
      heure: new Date(t).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }),
      statut: call.DepartureStatus && call.DepartureStatus !== "onTime" ? call.DepartureStatus : undefined,
    });
  }
  return out.sort((a, b) => a.minutes - b.minutes).slice(0, 8);
}

export const STATUTS: Record<string, string> = { delayed: "retardé", cancelled: "supprimé", early: "en avance", noReport: "non suivi" };
