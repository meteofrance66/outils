import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { brouillardPrevu } from '@/lib/carte-meteo/brouillard-serveur';

export const dynamic = 'force-dynamic';

/** GET /api/brouillard/ : ?quand=AAAA-MM-JJ-matin : visibilité la plus faible prévue par HARMONIE. */
export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`brouillard:${ip}`, 60, 60_000)) return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  try {
    const prevu = await brouillardPrevu((new URL(req.url).searchParams.get('quand') ?? '').slice(0, 16));
    if (!prevu) return NextResponse.json({ erreur: 'Prévision momentanément indisponible.' }, { status: 503 });
    return NextResponse.json(prevu, { headers: { 'Cache-Control': 'public, max-age=600' } });
  } catch (erreur) {
    console.error('Brouillard', erreur);
    return NextResponse.json({ erreur: 'Prévision momentanément indisponible.' }, { status: 503 });
  }
}
