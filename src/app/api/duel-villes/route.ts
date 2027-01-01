import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import type { DonneesDuel, PrevisionDuel } from '@/lib/carte-meteo/duel-villes';

export const dynamic = 'force-dynamic';

/**
 * GET /api/duel-villes/?a=lat,lon&b=lat,lon&depart=0|1 : prévision quotidienne de deux villes sur 3 jours, à partir d'aujourd'hui (0)
 * ou de demain (1). Open-Meteo, modèles de Météo-France (AROME puis ARPEGE). Gardé une heure par paire de points.
 */
const DUREE = 3_600_000;
const memoire = new Map<string, { a: number; v: DonneesDuel }>();
type Reponse = { daily?: { time: string[]; temperature_2m_max: (number | null)[]; temperature_2m_min: (number | null)[]; precipitation_sum: (number | null)[]; wind_gusts_10m_max: (number | null)[]; sunshine_duration: (number | null)[] } };

function point(s: string | null): [number, number] | null {
  const m = s?.match(/^(-?\d{1,2}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)$/);
  if (!m) return null;
  const lat = Math.round(Number(m[1]) * 100) / 100;
  const lon = Math.round(Number(m[2]) * 100) / 100;
  return lat >= 41 && lat <= 51.5 && lon >= -5.5 && lon <= 10 ? [lat, lon] : null;
}

export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`duel-villes:${ip}`, 30, 60_000)) return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  const q = new URL(req.url).searchParams;
  const a = point(q.get('a'));
  const b = point(q.get('b'));
  const depart = q.get('depart') === '0' ? 0 : 1;
  if (!a || !b) return NextResponse.json({ erreur: 'Villes inconnues (France métropolitaine seulement).' }, { status: 400 });
  const cle = `${a}|${b}|${depart}`;
  const connu = memoire.get(cle);
  if (connu && Date.now() - connu.a < DUREE) return NextResponse.json({ duel: connu.v }, { headers: { 'Cache-Control': 'public, max-age=900' } });
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${a[0]},${b[0]}&longitude=${a[1]},${b[1]}&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,wind_gusts_10m_max,sunshine_duration&models=meteofrance_seamless&forecast_days=4&timezone=Europe%2FParis`;
    const r = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(30_000) });
    if (!r.ok) throw new Error(`Open-Meteo ${r.status}`);
    const rep = (await r.json()) as Reponse[];
    const lire = (x: Reponse | undefined): PrevisionDuel | null => {
      const d = x?.daily;
      if (!d) return null;
      const s = <T,>(l: T[]) => l.slice(depart, depart + 3);
      return { tx: s(d.temperature_2m_max), tn: s(d.temperature_2m_min), pluie: s(d.precipitation_sum), rafales: s(d.wind_gusts_10m_max), soleil: s(d.sunshine_duration) };
    };
    const pa = lire(rep[0]);
    const pb = lire(rep[1]);
    const jours = rep[0]?.daily?.time.slice(depart, depart + 3) ?? [];
    if (!pa || !pb || jours.length < 3) throw new Error('Prévision incomplète.');
    const v: DonneesDuel = { jours, a: pa, b: pb, source: 'Open-Meteo, modèles AROME et ARPEGE de Météo-France' };
    memoire.set(cle, { a: Date.now(), v });
    if (memoire.size > 300) memoire.delete(memoire.keys().next().value!);
    return NextResponse.json({ duel: v }, { headers: { 'Cache-Control': 'public, max-age=900' } });
  } catch (e) {
    console.error('[duel-villes]', (e as Error).message);
    return NextResponse.json({ erreur: 'Prévisions momentanément indisponibles.' }, { status: 502 });
  }
}
