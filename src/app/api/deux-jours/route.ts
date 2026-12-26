import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import type { DeuxJours } from '@/lib/carte-meteo/deux-jours';
import { deuxJours } from '@/lib/carte-meteo/deux-jours-serveur';
import { CODES_DEPARTEMENTS } from '@/lib/carte-meteo/previsions-modeles';

export const dynamic = 'force-dynamic';

const caches = new Map<string, { quand: number; donnees: Promise<DeuxJours> }>();
const DUREE = 10 * 60_000;

/** GET /api/deux-jours/?deps=66,11[&debut=-1|0|1] : températures de deux jours qui se suivent dans les villes de la zone ; sans `deps`, la France. */
export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`deux-jours:${ip}`, 30, 60_000)) return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  const url = new URL(req.url);
  const demandes = url.searchParams.get('deps');
  const deps = demandes ? [...new Set(demandes.split(','))].sort() : CODES_DEPARTEMENTS;
  if (deps.length > 96 || deps.some((d) => !CODES_DEPARTEMENTS.includes(d))) return NextResponse.json({ erreur: 'Département inconnu.' }, { status: 400 });
  const debut = url.searchParams.get('debut') === '-1' ? -1 : url.searchParams.get('debut') === '1' ? 1 : 0;
  const cle = `${debut}|${demandes ? deps.join() : 'france'}`;
  let garde = caches.get(cle);
  if (!garde || Date.now() - garde.quand > DUREE) {
    garde = { quand: Date.now(), donnees: deuxJours(deps, debut) };
    caches.set(cle, garde);
    if (caches.size > 60) caches.delete(caches.keys().next().value!);
  }
  try {
    return NextResponse.json(await garde.donnees, { headers: { 'Cache-Control': 'private, max-age=300' } });
  } catch (e) {
    caches.delete(cle);
    console.error('Températures de deux jours', e);
    return NextResponse.json({ erreur: 'Prévisions momentanément indisponibles.' }, { status: 503 });
  }
}
