import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { aujourdhuiParis, estModele, type ModeleSource } from '@/lib/carte-meteo/previsions-modeles';
import { chargerPointsNeige } from '@/lib/carte-meteo/sources';
import { ZONES_NEIGE } from '@/lib/carte-meteo/zones-neige';

const MODELES_NEIGE: ModeleSource[] = ['arome', 'arpege', 'cep', 'gfs'];

/** GET /api/carte-meteo/neige-massif/?massif=pyrenees&modele=cep : points de grille du massif (altitude, pluie, température) pour les vidéos de neige et de précipitations (massif : voir zones-neige.ts). */
export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`carte-meteo-neige-massif:${ip}`, 20, 60_000)) {
    return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  }
  const url = new URL(req.url);
  const massif = url.searchParams.get('massif') ?? 'pyrenees';
  const deps = ZONES_NEIGE.find((z) => z.id === massif)?.deps;
  if (!deps) return NextResponse.json({ erreur: 'Massif inconnu.' }, { status: 400 });
  const demande = url.searchParams.get('modele');
  const modele: ModeleSource = estModele(demande) && MODELES_NEIGE.includes(demande as ModeleSource) ? (demande as ModeleSource) : 'cep';
  try {
    const donnees = await chargerPointsNeige(modele, deps, aujourdhuiParis(), 7);
    return NextResponse.json(donnees, { headers: { 'Cache-Control': 'public, max-age=600' } });
  } catch (e) {
    console.error('Neige du massif indisponible', modele, e);
    return NextResponse.json({ erreur: 'Prévisions momentanément indisponibles' }, { status: 503 });
  }
}
