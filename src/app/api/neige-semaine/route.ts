import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { neigeSemaine } from '@/lib/carte-meteo/neige-semaine-serveur';

export const dynamic = 'force-dynamic';

/** GET /api/neige-semaine/ : probabilité de neige sur plusieurs jours (CEP), pour l'affiche « Probabilité qu'il neige cette semaine ». */
export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`neige-semaine:${ip}`, 60, 60_000)) return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  const f = await neigeSemaine();
  if (!f) return NextResponse.json({ erreur: 'Prévisions de neige momentanément indisponibles. Réessayez plus tard.' }, { status: 503 });
  return NextResponse.json(f, { headers: { 'Cache-Control': 'public, max-age=600' } });
}
