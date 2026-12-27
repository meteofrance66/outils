import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { routesPrevues } from '@/lib/carte-meteo/meteo-routes-serveur';

export const dynamic = 'force-dynamic';

/** GET /api/meteo-routes/ : ?jour=AAAA-MM-JJ&periode=matin : verglas, neige, brouillard, vent de côté et pluie prévus sur chaque tronçon de public/autoroutes.json. */
export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`meteo-routes:${ip}`, 60, 60_000)) return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  try {
    const prevu = await routesPrevues((new URL(req.url).searchParams.get('jour') ?? '').slice(0, 10), (new URL(req.url).searchParams.get('periode') ?? '').slice(0, 12));
    if (!prevu) return NextResponse.json({ erreur: 'Prévision momentanément indisponible.' }, { status: 503 });
    return NextResponse.json(prevu, { headers: { 'Cache-Control': 'public, max-age=600' } });
  } catch (erreur) {
    console.error('Météo des routes', erreur);
    return NextResponse.json({ erreur: 'Prévision momentanément indisponible.' }, { status: 503 });
  }
}
