import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { zeroPrevu } from '@/lib/carte-meteo/pluie-neige-serveur';

export const dynamic = 'force-dynamic';

/** GET /api/altitude-zero/?jour=AAAA-MM-JJ : altitude du 0°C prévue par ARPEGE (Météo-France), un point par carré d’environ 10 km. */
export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`altitude-zero:${ip}`, 60, 60_000)) return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  try {
    const prevu = await zeroPrevu((new URL(req.url).searchParams.get('jour') ?? '').slice(0, 10));
    if (!prevu) return NextResponse.json({ erreur: 'Prévision momentanément indisponible.' }, { status: 503 });
    return NextResponse.json(prevu, { headers: { 'Cache-Control': 'public, max-age=600' } });
  } catch (erreur) {
    console.error('Altitude du 0°C', erreur);
    return NextResponse.json({ erreur: 'Prévision momentanément indisponible.' }, { status: 503 });
  }
}
