import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { indicateurThermique } from '@/lib/carte-meteo/indicateur-thermique-serveur';

export const dynamic = 'force-dynamic';

/** GET /api/indicateur-thermique/ : température moyenne de la France prévue sur 10 jours, et sa normale. */
export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`indicateur:${ip}`, 30, 60_000)) return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  const indicateur = await indicateurThermique();
  if (!indicateur) return NextResponse.json({ erreur: 'Indicateur thermique momentanément indisponible.' }, { status: 503 });
  return NextResponse.json({ indicateur }, { headers: { 'Cache-Control': 'public, max-age=600' } });
}
