import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { chaleur, fissures, grilleLogements, previsionChaleur } from '@/lib/carte-meteo/logements-serveur';

export const dynamic = 'force-dynamic';

/**
 * GET /api/logements/?carte=grille | fissures&quand=recent|AAAA | chaleur&quand=AAAA | prevision : estimations du risque de fissures et de la surchauffe
 * des logements, maille par maille (8 km), dans l'ordre de la grille.
 */
export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`logements:${ip}`, 60, 60_000)) return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  const q = new URL(req.url).searchParams;
  const quand = (q.get('quand') ?? '').slice(0, 10);
  const lecteurs: Record<string, () => Promise<object>> = { grille: grilleLogements, fissures: () => fissures(quand), chaleur: () => chaleur(quand), prevision: previsionChaleur };
  const carte = q.get('carte') ?? '';
  if (!Object.hasOwn(lecteurs, carte)) return NextResponse.json({ erreur: 'Carte inconnue.' }, { status: 400 });
  try {
    return NextResponse.json(await lecteurs[carte](), { headers: { 'Cache-Control': `public, max-age=${carte === 'grille' ? 86_400 : 1200}` } });
  } catch (erreur) {
    console.error('Logements', erreur);
    return NextResponse.json({ erreur: 'Estimation momentanément indisponible.' }, { status: 503 });
  }
}
