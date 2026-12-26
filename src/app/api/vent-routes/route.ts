import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { ventRoutes } from '@/lib/carte-meteo/vent-routes-serveur';

export const dynamic = 'force-dynamic';

/** GET /api/vent-routes/?jour=AAAA-MM-JJ : vent de travers prévu par Météo-France sur chaque tronçon de public/autoroutes.json. */
export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`vent-routes:${ip}`, 60, 60_000)) return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  try {
    const vent = await ventRoutes((new URL(req.url).searchParams.get('jour') ?? '').slice(0, 10));
    if (!vent) return NextResponse.json({ erreur: 'Prévision du vent momentanément indisponible.' }, { status: 503 });
    return NextResponse.json(vent, { headers: { 'Cache-Control': 'public, max-age=600' } });
  } catch (erreur) {
    console.error('Vent sur les routes', erreur);
    return NextResponse.json({ erreur: 'Prévision du vent momentanément indisponible.' }, { status: 503 });
  }
}
