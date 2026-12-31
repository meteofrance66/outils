import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { vigilanceDuJour } from '@/lib/carte-meteo/idees-posts-serveur';

export const dynamic = 'force-dynamic';

/** GET /api/vigilance/ : la vigilance officielle de Météo-France (départements en jaune ou plus), pour les alertes de la page des outils. */
export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`vigilance:${ip}`, 30, 60_000)) return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  try {
    const vigilance = await vigilanceDuJour();
    if (!vigilance) return NextResponse.json({ erreur: 'Bulletin de vigilance trop ancien ou illisible.' }, { status: 503 });
    return NextResponse.json({ vigilance }, { headers: { 'Cache-Control': 'public, max-age=120' } });
  } catch (erreur) {
    console.error('Vigilance', erreur);
    return NextResponse.json({ erreur: 'Vigilance momentanément indisponible.' }, { status: 503 });
  }
}
