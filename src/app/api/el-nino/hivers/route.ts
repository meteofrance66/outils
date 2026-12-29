import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { ZONES_HIVER, type ZoneHiver } from '@/lib/carte-meteo/el-nino';
import { hiversElNinoServeur } from '@/lib/carte-meteo/el-nino-serveur';

export const dynamic = 'force-dynamic';

/** GET /api/el-nino/hivers/?zone=po|occitanie|france : hivers des grands El Niño d'après les relevés quotidiens, comparés à la normale. */
export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`el-nino-hivers:${ip}`, 30, 60_000)) return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  const zone = new URL(req.url).searchParams.get('zone') ?? 'po';
  if (!(zone in ZONES_HIVER)) return NextResponse.json({ erreur: 'Zone inconnue.' }, { status: 400 });
  const h = await hiversElNinoServeur(zone as ZoneHiver);
  if (!h) return NextResponse.json({ erreur: 'Relevés des hivers momentanément indisponibles. Réessayez plus tard.' }, { status: 503 });
  return NextResponse.json(h, { headers: { 'Cache-Control': 'public, max-age=1800' } });
}
