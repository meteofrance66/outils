import 'server-only';
import { COTES, type VentLittoral } from './vent-littoral';

/**
 * Vent aux repères des côtes : Open-Meteo, modèles de Météo-France (AROME, puis ARPEGE au-delà de sa portée), sur 3 jours.
 * Gardé une heure ; l'ancien sert pendant le calcul, ou si Open-Meteo ne répond pas.
 */
const URL_PREVISION = 'https://api.open-meteo.com/v1/forecast';
const DUREE = 3_600_000;
const HEURES = 72;

let memoire: { a: number; v: VentLittoral } | null = null;
let enCours: Promise<VentLittoral> | null = null;

type Reponse = { hourly?: { time: string[]; wind_speed_10m: (number | null)[]; wind_gusts_10m: (number | null)[]; wind_direction_10m: (number | null)[] } };

async function calculer(): Promise<VentLittoral> {
  const url = `${URL_PREVISION}?latitude=${COTES.map((c) => c.lat).join(',')}&longitude=${COTES.map((c) => c.lon).join(',')}&hourly=wind_speed_10m,wind_gusts_10m,wind_direction_10m&models=meteofrance_seamless&forecast_days=4&timezone=GMT`;
  const r = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(45_000) });
  if (!r.ok) throw new Error(`Open-Meteo ${r.status}`);
  const rep = (await r.json()) as Reponse | Reponse[];
  const liste = Array.isArray(rep) ? rep : [rep];
  const temps = liste[0]?.hourly?.time ?? [];
  // Toutes les 3 heures (heures UTC multiples de 3), de l'heure en cours à 72 heures plus tard.
  const depuis = Date.now() - 3 * 3_600_000;
  const rangs = temps.map((t, i) => [Date.parse(`${t}:00Z`), i] as const).filter(([t]) => t >= depuis && new Date(t).getUTCHours() % 3 === 0).slice(0, HEURES / 3 + 1);
  if (rangs.length < 8) throw new Error('Prévision du vent incomplète.');
  const arrondi = (x: number | null | undefined) => (x == null ? null : Math.round(x));
  return {
    genere: new Date().toISOString(),
    source: 'Open-Meteo, modèles AROME et ARPEGE de Météo-France',
    heures: rangs.map(([t]) => new Date(t).toISOString()),
    points: COTES.map((c, k) => {
      const h = liste[k]?.hourly;
      return {
        ...c,
        v: rangs.map(([, i]) => arrondi(h?.wind_speed_10m[i])),
        r: rangs.map(([, i]) => arrondi(h?.wind_gusts_10m[i])),
        d: rangs.map(([, i]) => arrondi(h?.wind_direction_10m[i])),
      };
    }),
  };
}

export async function ventLittoral(): Promise<VentLittoral | null> {
  if (memoire && Date.now() - memoire.a < DUREE) return memoire.v;
  enCours ??= calculer().finally(() => (enCours = null));
  try {
    const v = await enCours;
    memoire = { a: Date.now(), v };
    return v;
  } catch (e) {
    console.error('[vent-littoral]', (e as Error).message);
    return memoire?.v ?? null;
  }
}
