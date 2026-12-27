import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { eolienPrevu } from '@/lib/carte-meteo/production-eolienne-serveur';

export const dynamic = 'force-dynamic';

/** GET /api/production-eolienne/ : production éolienne prévue des prochains jours, pour la carte « Production éolienne prévue ». */
export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`production-eolienne:${ip}`, 60, 60_000)) return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  try {
    const prevu = await eolienPrevu();
    if (!prevu) return NextResponse.json({ erreur: 'Données momentanément indisponibles.' }, { status: 503 });
    return NextResponse.json(prevu, { headers: { 'Cache-Control': 'public, max-age=600' } });
  } catch (erreur) {
    console.error('Production éolienne', erreur);
    return NextResponse.json({ erreur: 'Données momentanément indisponibles.' }, { status: 503 });
  }
}
