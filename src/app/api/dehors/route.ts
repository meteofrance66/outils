import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { dehorsPrevu } from '@/lib/carte-meteo/dehors-serveur';

export const dynamic = 'force-dynamic';

/** GET /api/dehors/ : ?jour=AAAA-MM-JJ : temps prévu entre 9 h et 19 h, pour les cartes « Activités dehors » et « Où s'abriter du vent ? ». */
export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`dehors:${ip}`, 60, 60_000)) return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  try {
    const prevu = await dehorsPrevu((new URL(req.url).searchParams.get('jour') ?? '').slice(0, 10));
    if (!prevu) return NextResponse.json({ erreur: 'Prévision momentanément indisponible.' }, { status: 503 });
    return NextResponse.json(prevu, { headers: { 'Cache-Control': 'public, max-age=600' } });
  } catch (erreur) {
    console.error('Activités dehors', erreur);
    return NextResponse.json({ erreur: 'Prévision momentanément indisponible.' }, { status: 503 });
  }
}
