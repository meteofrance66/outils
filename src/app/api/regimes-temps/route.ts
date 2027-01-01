import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { classerRegime, REGIMES, type DonneesRegimes, type JourRegime } from '@/lib/carte-meteo/regimes-temps';
import { LATS_REGIMES, LONS_REGIMES } from '@/lib/carte-meteo/regimes-temps-donnees';

export const dynamic = 'force-dynamic';

/**
 * GET /api/regimes-temps/ : le régime de temps de chaque jour sur l'Atlantique et l'Europe. Les 14 derniers jours d'après l'analyse
 * ECMWF (un régime par jour), les 15 prochains en part des 51 membres de l'ensemble ECMWF. Géopotentiel à 500 hPa de 12h00 UTC
 * sur 49 points (Open-Meteo). Gardé trois heures.
 */
const DUREE = 3 * 3_600_000;
const PASSE = 14;
let memoire: { a: number; v: DonneesRegimes } | null = null;
const POINTS = LATS_REGIMES.flatMap((lat) => LONS_REGIMES.map((lon) => [lat, lon] as const));
const COORD = `latitude=${POINTS.map((p) => p[0]).join(',')}&longitude=${POINTS.map((p) => p[1]).join(',')}`;
type Point = { hourly?: Record<string, (number | null)[] | string[]> };

async function lire(url: string): Promise<Point[]> {
  const r = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(60_000) });
  if (!r.ok) throw new Error(`Open-Meteo ${r.status}`);
  const j = (await r.json()) as Point[] | Point;
  if (!Array.isArray(j) || j.length !== POINTS.length) throw new Error('Open-Meteo : réponse incomplète.');
  return j;
}

/** Les champs de 12h00 de chaque série (membre), par jour. */
function champs(points: Point[]): Map<string, number[][]> {
  const temps = (points[0].hourly?.time ?? []) as string[];
  const series = Object.keys(points[0].hourly ?? {}).filter((k) => k.startsWith('geopotential_height_500hPa'));
  const sortie = new Map<string, number[][]>();
  temps.forEach((t, i) => {
    if (!t.endsWith('T12:00')) return;
    const l: number[][] = [];
    for (const s of series) {
      const z = points.map((p) => (p.hourly?.[s] as (number | null)[] | undefined)?.[i] ?? null);
      if (z.every((v): v is number => v != null)) l.push(z);
    }
    if (l.length) sortie.set(t.slice(0, 10), l);
  });
  return sortie;
}

export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`regimes-temps:${ip}`, 20, 60_000)) return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  if (memoire && Date.now() - memoire.a < DUREE) return NextResponse.json({ regimes: memoire.v }, { headers: { 'Cache-Control': 'public, max-age=1800' } });
  try {
    const aujourdhui = new Date().toISOString().slice(0, 10);
    const [ensemble, analyse] = await Promise.all([
      lire(`https://ensemble-api.open-meteo.com/v1/ensemble?${COORD}&hourly=geopotential_height_500hPa&models=ecmwf_ifs025&forecast_days=15&temporal_resolution=hourly_6&timezone=UTC`),
      lire(`https://historical-forecast-api.open-meteo.com/v1/forecast?${COORD}&hourly=geopotential_height_500hPa&models=ecmwf_ifs025&past_days=${PASSE}&forecast_days=1&temporal_resolution=hourly_6&timezone=UTC`),
    ]);
    const prevus = champs(ensemble);
    const passes = champs(analyse);
    const jours: JourRegime[] = [];
    for (const [jour, l] of passes) {
      if (jour >= aujourdhui) continue;
      const parts = Array(REGIMES.length + 1).fill(0) as number[];
      const k = classerRegime(l[0], jour);
      parts[k < 0 ? REGIMES.length : k] = 100;
      jours.push({ jour, passe: true, parts, membres: 1 });
    }
    for (const [jour, l] of prevus) {
      // Un jour n'est retenu que si presque tous les membres y sont.
      if (jour < aujourdhui || l.length < 40) continue;
      const compte = Array(REGIMES.length + 1).fill(0) as number[];
      for (const z of l) {
        const k = classerRegime(z, jour);
        compte[k < 0 ? REGIMES.length : k]++;
      }
      // Parts arrondies dont le total fait 100 (plus forts restes).
      const brut = compte.map((c) => (100 * c) / l.length);
      const parts = brut.map(Math.floor);
      const reste = 100 - parts.reduce((a, b) => a + b, 0);
      brut.map((v, i) => [v - Math.floor(v), i] as const).sort((a, b) => b[0] - a[0]).slice(0, reste).forEach(([, i]) => parts[i]++);
      jours.push({ jour, passe: false, parts, membres: l.length });
    }
    jours.sort((a, b) => a.jour.localeCompare(b.jour));
    if (jours.filter((j) => !j.passe).length < 7) throw new Error('Prévision de l’ensemble incomplète.');
    const v: DonneesRegimes = { jours, aujourdhui, source: 'Open-Meteo : analyse et ensemble ECMWF IFS (51 membres)' };
    memoire = { a: Date.now(), v };
    return NextResponse.json({ regimes: v }, { headers: { 'Cache-Control': 'public, max-age=1800' } });
  } catch (e) {
    console.error('[regimes-temps]', (e as Error).message);
    return NextResponse.json({ erreur: 'Régimes de temps momentanément indisponibles.' }, { status: 502 });
  }
}
