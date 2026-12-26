import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { givrePrevu } from '@/lib/carte-meteo/gelee-blanche-serveur';

export const dynamic = 'force-dynamic';

/** GET /api/gelee-blanche/?jour=AAAA-MM-JJ : givre du matin et température mini, prévus par AROME puis ARPEGE (Météo-France), un point par carré d’environ 10 km. */
export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`gelee-blanche:${ip}`, 60, 60_000)) return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  try {
    const givre = await givrePrevu((new URL(req.url).searchParams.get('jour') ?? '').slice(0, 10));
    if (!givre) return NextResponse.json({ erreur: 'Prévision du givre momentanément indisponible.' }, { status: 503 });
    return NextResponse.json(givre, { headers: { 'Cache-Control': 'public, max-age=600' } });
  } catch (erreur) {
    console.error('Gelée blanche', erreur);
    return NextResponse.json({ erreur: 'Prévision du givre momentanément indisponible.' }, { status: 503 });
  }
}
