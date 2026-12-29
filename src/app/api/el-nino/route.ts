import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { donneesElNino } from '@/lib/carte-meteo/el-nino-serveur';

export const dynamic = 'force-dynamic';

/** GET /api/el-nino/ : carte de la mer du Pacifique, indices et prévision de la NOAA, pour l'affiche El Niño. */
export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`el-nino:${ip}`, 60, 60_000)) return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  const d = await donneesElNino();
  if (!d) return NextResponse.json({ erreur: 'Données El Niño momentanément indisponibles. Réessayez plus tard.' }, { status: 503 });
  return NextResponse.json(d, { headers: { 'Cache-Control': 'public, max-age=1800' } });
}
