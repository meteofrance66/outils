import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { ficheClimat } from '@/lib/carte-meteo/fiche-climat-serveur';
import { calculerHistoire, type PasseStation } from '@/lib/carte-meteo/histoire-station';
import passes from '@/lib/carte-meteo/histoire-stations.json';
import { jourDeCase } from '@/lib/carte-meteo/pluie-manque';
import { relevesStation } from '@/lib/carte-meteo/releves-jour-serveur';

export const dynamic = 'force-dynamic';

/** GET /api/histoire-station/?station=66136001 : première mesure, déplacements, période de chaque mesure, température de chaque année et records d'une station. */
export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`histoire-station:${ip}`, 60, 60_000)) {
    return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  }
  const id = new URL(req.url).searchParams.get('station') ?? '';
  if (!/^\d{8}$/.test(id)) return NextResponse.json({ erreur: 'Station inconnue.' }, { status: 400 });
  try {
    const passe = (passes.stations as unknown as Record<string, PasseStation | undefined>)[id];
    const fiche = passe && (await ficheClimat(id));
    const releves = fiche && (await relevesStation(id));
    const derniere = releves && releves.tx.size ? Math.max(...releves.tx.keys()) : 0;
    const histoire = releves && derniere ? calculerHistoire(fiche, passe, releves, jourDeCase(derniere * 366 + releves.tx.get(derniere)!.findLastIndex((v) => v != null))) : null;
    if (!histoire) return NextResponse.json({ erreur: 'Pas assez de mesures pour raconter l’histoire de cette station. Choisissez-en une autre.' }, { status: 404 });
    return NextResponse.json({ histoire }, { headers: { 'Cache-Control': 'public, max-age=1800' } });
  } catch (erreur) {
    console.error('Histoire d’une station', erreur);
    return NextResponse.json({ erreur: 'Relevés momentanément indisponibles.' }, { status: 503 });
  }
}
