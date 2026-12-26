import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { soireePrevue } from '@/lib/carte-meteo/reveillon-serveur';

export const dynamic = 'force-dynamic';

/** GET /api/reveillon/?jour=AAAA-MM-JJ : ciel, température à minuit et rafales des soirées du 24 et du 31 décembre, un point par carré d’environ 10 km. */
export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`reveillon:${ip}`, 60, 60_000)) return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  try {
    const soiree = await soireePrevue((new URL(req.url).searchParams.get('jour') ?? '').slice(0, 10));
    if (!soiree) return NextResponse.json({ erreur: 'La prévision arrive environ quinze jours avant le réveillon : revenez à la mi-décembre.' }, { status: 503 });
    return NextResponse.json(soiree, { headers: { 'Cache-Control': 'public, max-age=600' } });
  } catch (erreur) {
    console.error('Réveillon', erreur);
    return NextResponse.json({ erreur: 'Prévision du réveillon momentanément indisponible.' }, { status: 503 });
  }
}
