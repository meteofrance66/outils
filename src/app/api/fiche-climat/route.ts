import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { ficheClimat, stationsClimat } from '@/lib/carte-meteo/fiche-climat-serveur';

export const dynamic = 'force-dynamic';

/** GET /api/fiche-climat/ : stations qui ont une fiche climatologique ; ?station=NUMERO : ses normales 1991-2020 et ses records. */
export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`fiche-climat:${ip}`, 60, 60_000)) {
    return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  }
  const id = new URL(req.url).searchParams.get('station');
  if (id != null && !/^\d{8}$/.test(id)) return NextResponse.json({ erreur: 'Station inconnue.' }, { status: 400 });
  try {
    const reponse = id == null ? { stations: await stationsClimat() } : { fiche: await ficheClimat(id) };
    if ('fiche' in reponse && !reponse.fiche) return NextResponse.json({ erreur: 'Pas de fiche climat pour cette station.' }, { status: 404 });
    return NextResponse.json(reponse, { headers: { 'Cache-Control': 'public, max-age=3600' } });
  } catch (erreur) {
    console.error('Fiche climat', erreur);
    return NextResponse.json({ erreur: 'Fiches climat momentanément indisponibles.' }, { status: 503 });
  }
}
