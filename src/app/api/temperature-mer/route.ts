import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { merDuJour } from '@/lib/carte-meteo/temperature-mer-serveur';

export const dynamic = 'force-dynamic';

/** GET /api/temperature-mer/ : température de la mer du jour, pour la carte « Température de la mer ». */
export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`temperature-mer:${ip}`, 60, 60_000)) return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  try {
    const mer = await merDuJour();
    if (!mer) return NextResponse.json({ erreur: 'Données momentanément indisponibles.' }, { status: 503 });
    return NextResponse.json(mer, { headers: { 'Cache-Control': 'public, max-age=600' } });
  } catch (erreur) {
    console.error('Température de la mer', erreur);
    return NextResponse.json({ erreur: 'Données momentanément indisponibles.' }, { status: 503 });
  }
}
