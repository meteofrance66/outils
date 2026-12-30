import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { previsionNouvelAn } from '@/lib/carte-meteo/nouvel-an-serveur';

export const dynamic = 'force-dynamic';

/** GET /api/nouvel-an/ : vent, pluie et neige en montagne prévus le 1er janvier qui vient (du 18 décembre au 1er janvier), pour l’indice de perturbation. */
export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`nouvel-an:${ip}`, 60, 60_000)) return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  try {
    const prevision = await previsionNouvelAn();
    return NextResponse.json({ prevision }, { headers: { 'Cache-Control': 'public, max-age=600' } });
  } catch (erreur) {
    console.error('Nouvel An', erreur);
    return NextResponse.json({ prevision: null });
  }
}
