import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { productionPrevue } from '@/lib/carte-meteo/production-solaire-serveur';

export const dynamic = 'force-dynamic';

/** GET /api/production-solaire/ : production solaire prévue des prochains jours, pour la carte « Production solaire prévue ». */
export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`production-solaire:${ip}`, 60, 60_000)) return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  try {
    const prevu = await productionPrevue();
    if (!prevu) return NextResponse.json({ erreur: 'Données momentanément indisponibles.' }, { status: 503 });
    return NextResponse.json(prevu, { headers: { 'Cache-Control': 'public, max-age=600' } });
  } catch (erreur) {
    console.error('Production solaire', erreur);
    return NextResponse.json({ erreur: 'Données momentanément indisponibles.' }, { status: 503 });
  }
}
