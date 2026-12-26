import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { premieresGelees } from '@/lib/carte-meteo/dernier-gel-serveur';
import { getSix, getSnapshot } from '@/lib/obs/store';

export const dynamic = 'force-dynamic';

/** GET /api/premieres-gelees/ : premier jour à 0°C ou moins de la saison et date habituelle, station par station (Météo-France). */
export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`premieres-gelees:${ip}`, 60, 60_000)) return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  try {
    const r = await premieresGelees(await getSnapshot(), getSix());
    if (!r) return NextResponse.json({ erreur: 'Dates de gel momentanément indisponibles.' }, { status: 503 });
    return NextResponse.json(r, { headers: { 'Cache-Control': 'public, max-age=900' } });
  } catch (erreur) {
    console.error('Premières gelées', erreur);
    return NextResponse.json({ erreur: 'Dates de gel momentanément indisponibles.' }, { status: 503 });
  }
}
