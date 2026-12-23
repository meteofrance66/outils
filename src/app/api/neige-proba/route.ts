import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { chargerNeigeProba } from '@/lib/neige-proba';

export const dynamic = 'force-dynamic';

/** GET /api/neige-proba/ : probabilité de neige en Europe sur 10 jours (la carte de France est livrée avec la page). */
export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`neige-proba:${ip}`, 20, 60_000)) {
    return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  }
  const donnees = await chargerNeigeProba('europe');
  if (!donnees) return NextResponse.json({ erreur: 'La carte d’Europe n’est pas disponible pour le moment. Réessayez plus tard.' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  return NextResponse.json(donnees, { headers: { 'Cache-Control': 'public, max-age=600' } });
}
