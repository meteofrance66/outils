import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import type { DonneesTour, PrevisionTour } from '@/lib/carte-meteo/tour-meteo';

export const dynamic = 'force-dynamic';

/**
 * GET /api/tour-meteo/?p=lat,lon|lat,lon…&jour=0|1 : prévision du jour (aujourd'hui 0, demain 1) de 2 à 14 villes.
 * Open-Meteo, modèles de Météo-France (AROME puis ARPEGE). Gardé une heure par liste de villes.
 */
const DUREE = 3_600_000;
const memoire = new Map<string, { a: number; v: DonneesTour }>();
type Reponse = { daily?: { time: string[]; weather_code: (number | null)[]; temperature_2m_max: (number | null)[]; temperature_2m_min: (number | null)[]; precipitation_sum: (number | null)[]; wind_gusts_10m_max: (number | null)[] } };

function point(s: string): [number, number] | null {
  const m = s.match(/^(-?\d{1,2}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)$/);
  if (!m) return null;
  const lat = Math.round(Number(m[1]) * 100) / 100;
  const lon = Math.round(Number(m[2]) * 100) / 100;
  return lat >= 41 && lat <= 51.5 && lon >= -5.5 && lon <= 10 ? [lat, lon] : null;
}

export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`tour-meteo:${ip}`, 30, 60_000)) return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  const q = new URL(req.url).searchParams;
  const points = (q.get('p') ?? '').split('|').map(point);
  const jour = q.get('jour') === '1' ? 1 : 0;
  if (points.length < 2 || points.length > 14 || points.some((p) => !p)) return NextResponse.json({ erreur: 'Villes inconnues (France métropolitaine, 2 à 14 villes).' }, { status: 400 });
  const pts = points as [number, number][];
  const cle = `${pts.join('|')}|${jour}`;
  const connu = memoire.get(cle);
  if (connu && Date.now() - connu.a < DUREE) return NextResponse.json({ tour: connu.v }, { headers: { 'Cache-Control': 'public, max-age=900' } });
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${pts.map((p) => p[0]).join(',')}&longitude=${pts.map((p) => p[1]).join(',')}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,wind_gusts_10m_max&models=meteofrance_seamless&forecast_days=2&timezone=Europe%2FParis`;
    const r = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(30_000) });
    if (!r.ok) throw new Error(`Open-Meteo ${r.status}`);
    const brut = (await r.json()) as Reponse | Reponse[];
    const rep = Array.isArray(brut) ? brut : [brut];
    const previsions = rep.map((x): PrevisionTour => {
      const d = x.daily;
      return { code: d?.weather_code[jour] ?? null, tx: d?.temperature_2m_max[jour] ?? null, tn: d?.temperature_2m_min[jour] ?? null, pluie: d?.precipitation_sum[jour] ?? null, rafale: d?.wind_gusts_10m_max[jour] ?? null };
    });
    const j = rep[0]?.daily?.time[jour];
    if (!j || previsions.length !== pts.length) throw new Error('Prévision incomplète.');
    const v: DonneesTour = { jour: j, previsions, source: 'Open-Meteo, modèles AROME et ARPEGE de Météo-France' };
    memoire.set(cle, { a: Date.now(), v });
    if (memoire.size > 300) memoire.delete(memoire.keys().next().value!);
    return NextResponse.json({ tour: v }, { headers: { 'Cache-Control': 'public, max-age=900' } });
  } catch (e) {
    console.error('[tour-meteo]', (e as Error).message);
    return NextResponse.json({ erreur: 'Prévisions momentanément indisponibles.' }, { status: 502 });
  }
}
