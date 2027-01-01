import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { ventLittoral } from '@/lib/carte-meteo/vent-littoral-serveur';

export const dynamic = 'force-dynamic';

/** GET /api/vent-littoral/ : rafales, vent moyen et direction aux repères des côtes françaises, toutes les 3 heures sur 3 jours. */
export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`vent-littoral:${ip}`, 30, 60_000)) return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  const vent = await ventLittoral();
  if (!vent) return NextResponse.json({ erreur: 'Prévision du vent sur les côtes momentanément indisponible.' }, { status: 503 });
  return NextResponse.json({ vent }, { headers: { 'Cache-Control': 'public, max-age=600' } });
}
