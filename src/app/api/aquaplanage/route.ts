import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { aquaplanagePrevu } from '@/lib/carte-meteo/aquaplanage-serveur';

export const dynamic = 'force-dynamic';

/** GET /api/aquaplanage/?jour=AAAA-MM-JJ : pluie la plus forte prévue par Météo-France sur chaque tronçon de public/autoroutes.json. */
export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`aquaplanage:${ip}`, 60, 60_000)) return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  try {
    const pluie = await aquaplanagePrevu((new URL(req.url).searchParams.get('jour') ?? '').slice(0, 10));
    if (!pluie) return NextResponse.json({ erreur: 'Prévision de la pluie momentanément indisponible.' }, { status: 503 });
    return NextResponse.json(pluie, { headers: { 'Cache-Control': 'public, max-age=600' } });
  } catch (erreur) {
    console.error('Aquaplanage', erreur);
    return NextResponse.json({ erreur: 'Prévision de la pluie momentanément indisponible.' }, { status: 503 });
  }
}
