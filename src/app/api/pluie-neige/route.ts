import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { limitePrevue } from '@/lib/carte-meteo/pluie-neige-serveur';

export const dynamic = 'force-dynamic';

/** GET /api/pluie-neige/?jour=AAAA-MM-JJ : altitude à partir de laquelle il neige, prévue par ARPEGE (Météo-France), un point par carré d’environ 10 km. */
export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`pluie-neige:${ip}`, 60, 60_000)) return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  try {
    const limite = await limitePrevue((new URL(req.url).searchParams.get('jour') ?? '').slice(0, 10));
    if (!limite) return NextResponse.json({ erreur: 'Prévision de la neige momentanément indisponible.' }, { status: 503 });
    return NextResponse.json(limite, { headers: { 'Cache-Control': 'public, max-age=600' } });
  } catch (erreur) {
    console.error('Limite pluie-neige', erreur);
    return NextResponse.json({ erreur: 'Prévision de la neige momentanément indisponible.' }, { status: 503 });
  }
}
