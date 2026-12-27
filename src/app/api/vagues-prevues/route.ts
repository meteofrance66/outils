import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { vaguesPrevues } from '@/lib/carte-meteo/vagues-prevues-serveur';

export const dynamic = 'force-dynamic';

/** GET /api/vagues-prevues/ : hauteur des vagues prévue de Cerbère au Grau-du-Roi, pour la carte « Hauteur des vagues ». */
export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`vagues-prevues:${ip}`, 60, 60_000)) return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  try {
    const prevu = await vaguesPrevues();
    if (!prevu) return NextResponse.json({ erreur: 'Données momentanément indisponibles.' }, { status: 503 });
    return NextResponse.json(prevu, { headers: { 'Cache-Control': 'public, max-age=600' } });
  } catch (erreur) {
    console.error('Vagues prévues', erreur);
    return NextResponse.json({ erreur: 'Données momentanément indisponibles.' }, { status: 503 });
  }
}
