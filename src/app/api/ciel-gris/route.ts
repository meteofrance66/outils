import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { cielPrevu } from '@/lib/carte-meteo/ciel-gris-serveur';

export const dynamic = 'force-dynamic';

/** GET /api/ciel-gris/?jour=AAAA-MM-JJ : part de soleil, température de l'après-midi et pluie prévues par ARPEGE (Météo-France), un point par carré d'environ 10 km. */
export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`ciel-gris:${ip}`, 60, 60_000)) return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  try {
    const ciel = await cielPrevu((new URL(req.url).searchParams.get('jour') ?? '').slice(0, 10));
    if (!ciel) return NextResponse.json({ erreur: 'Prévision du ciel momentanément indisponible.' }, { status: 503 });
    return NextResponse.json(ciel, { headers: { 'Cache-Control': 'public, max-age=600' } });
  } catch (erreur) {
    console.error('Ciel prévu', erreur);
    return NextResponse.json({ erreur: 'Prévision du ciel momentanément indisponible.' }, { status: 503 });
  }
}
