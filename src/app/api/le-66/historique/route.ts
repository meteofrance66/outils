import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { historique66 } from '@/lib/carte-meteo/le66-histo-serveur';

export const dynamic = 'force-dynamic';

/** GET /api/le-66/historique/ : relevés quotidiens sur 400 jours, vent horaire et plus fortes valeurs de chaque mois des stations du 66. */
export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`le-66-h:${ip}`, 30, 60_000)) return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  const h = await historique66();
  if (!h) return NextResponse.json({ erreur: 'L’historique du 66 est momentanément indisponible.' }, { status: 503 });
  return NextResponse.json(h, { headers: { 'Cache-Control': 'public, max-age=900' } });
}
