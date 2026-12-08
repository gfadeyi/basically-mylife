// Météo (Open-Meteo, sans clé) : traduction des codes WMO et mise en forme. Pur, testé par scripts/check-infos.ts.

export interface Lieu { name: string; admin?: string; country?: string; latitude: number; longitude: number }
export interface Jour { date: string; code: number; min: number; max: number; pluie?: number }
export interface Prevision { at: number; temp: number; ressenti?: number; code: number; vent: number; jours: Jour[] }

const CODES: [number[], string, string][] = [
  [[0], "Ciel dégagé", "☀️"],
  [[1], "Plutôt dégagé", "🌤️"],
  [[2], "Partiellement nuageux", "⛅"],
  [[3], "Couvert", "☁️"],
  [[45, 48], "Brouillard", "🌫️"],
  [[51, 53, 55, 56, 57], "Bruine", "🌦️"],
  [[61, 63, 65, 66, 67, 80, 81, 82], "Pluie", "🌧️"],
  [[71, 73, 75, 77, 85, 86], "Neige", "🌨️"],
  [[95, 96, 99], "Orage", "⛈️"],
];
export function decrire(code: number): { label: string; emoji: string } {
  const c = CODES.find(([cs]) => cs.includes(code));
  return c ? { label: c[1], emoji: c[2] } : { label: "Temps inconnu", emoji: "🌡️" };
}

export const urlPrevision = (l: Pick<Lieu, "latitude" | "longitude">) =>
  `https://api.open-meteo.com/v1/forecast?latitude=${l.latitude.toFixed(3)}&longitude=${l.longitude.toFixed(3)}` +
  "&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m" +
  "&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=5";

export const urlRecherche = (q: string) =>
  `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q.trim())}&count=5&language=fr&format=json`;

/** Réponse Open-Meteo -> modèle compact ; lève une erreur si la forme n'est pas celle attendue. */
export function lirePrevision(j: unknown, now = Date.now()): Prevision {
  const r = j as { current?: Record<string, number>; daily?: Record<string, (number | string)[]> };
  const c = r.current, d = r.daily;
  if (!c || typeof c.temperature_2m !== "number" || !d || !Array.isArray(d.time)) throw new Error("Réponse météo inattendue");
  return {
    at: now,
    temp: Math.round(c.temperature_2m),
    ressenti: typeof c.apparent_temperature === "number" ? Math.round(c.apparent_temperature) : undefined,
    code: c.weather_code ?? -1,
    vent: Math.round(c.wind_speed_10m ?? 0),
    jours: d.time.map((date, i) => ({
      date: String(date),
      code: Number(d.weather_code?.[i] ?? -1),
      min: typeof d.temperature_2m_min?.[i] === "number" ? Math.round(d.temperature_2m_min[i] as number) : NaN,
      max: typeof d.temperature_2m_max?.[i] === "number" ? Math.round(d.temperature_2m_max[i] as number) : NaN,
      pluie: d.precipitation_probability_max?.[i] == null ? undefined : Number(d.precipitation_probability_max[i]),
    })).filter((x) => Number.isFinite(x.min) && Number.isFinite(x.max)), // jour sans min/max : pas affiché (évite « NaN° »)
  };
}

export function lireLieux(j: unknown): Lieu[] {
  const r = j as { results?: Lieu[] };
  return (r.results ?? []).filter((x) => typeof x.latitude === "number" && typeof x.longitude === "number")
    .map(({ name, admin1, country, latitude, longitude }: Lieu & { admin1?: string }) => ({ name, admin: admin1, country, latitude, longitude }));
}

/** Prévision à recharger : plus de 30 minutes, ou lieu changé. */
export const perimee = (p: Prevision | null, now: number) => !p || now - p.at > 30 * 60_000;

export const ilYa = (at: number, now: number) => {
  const m = Math.floor((now - at) / 60_000);
  return m < 1 ? "à l'instant" : m < 60 ? `il y a ${m} min` : `il y a ${Math.round(m / 60)} h`;
};
