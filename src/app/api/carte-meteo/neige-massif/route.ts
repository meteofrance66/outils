import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { aujourdhuiParis, estModele, type ModeleMeteo } from '@/lib/carte-meteo/previsions-modeles';
import { PrevisionsIndisponibles, chargerPointsNeige, chargerPointsNeigeMoyenne, chargerPointsObserves } from '@/lib/carte-meteo/sources';
import { horsZone, nomCompletModele } from '@/lib/carte-meteo/modeles-video';
import { ZONES_NEIGE } from '@/lib/carte-meteo/zones-neige';

/**
 * GET /api/carte-meteo/neige-massif/?massif=pyrenees&modele=cep[&orage=1][&rafale=1] : points de grille du massif (altitude, pluie, température,
 * risque d'orage avec `orage=1`, rafales avec `rafale=1`) pour les vidéos de neige, de précipitations et d'orages (massif : voir zones-neige.ts).
 * `modele=observe` : pluie et neige tombées sur les quatre derniers jours (radar, pluviomètres, AROME, stations), au lieu d'une prévision.
 */
export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`carte-meteo-neige-massif:${ip}`, 20, 60_000)) {
    return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  }
  const url = new URL(req.url);
  const massif = url.searchParams.get('massif') ?? 'pyrenees';
  const zone = ZONES_NEIGE.find((z) => z.id === massif);
  if (!zone) return NextResponse.json({ erreur: 'Massif inconnu.' }, { status: 400 });
  const deps = zone.deps;
  const options = { orage: url.searchParams.get('orage') === '1', rafale: url.searchParams.get('rafale') === '1', maille: zone.maille };
  const demande = url.searchParams.get('modele');
  if (demande === 'observe') {
    try {
      const donnees = await chargerPointsObserves(deps, { maille: zone.maille });
      return NextResponse.json(donnees, { headers: { 'Cache-Control': 'public, max-age=300' } });
    } catch (e) {
      console.error('Cumuls tombés indisponibles', massif, e);
      const erreur = e instanceof PrevisionsIndisponibles ? e.message : 'Cumuls tombés momentanément indisponibles. Réessayez dans quelques minutes.';
      return NextResponse.json({ erreur }, { status: 503 });
    }
  }
  const modele: ModeleMeteo = estModele(demande) ? demande : 'cep';
  const raison = horsZone(modele, deps);
  if (raison) return NextResponse.json({ erreur: `${nomCompletModele(modele)} ${raison}.` }, { status: 400 });
  try {
    const donnees = modele === 'moyenne' ? await chargerPointsNeigeMoyenne(deps, aujourdhuiParis(), 7, options) : await chargerPointsNeige(modele, deps, aujourdhuiParis(), 7, options);
    return NextResponse.json(donnees, { headers: { 'Cache-Control': 'public, max-age=600' } });
  } catch (e) {
    console.error('Neige du massif indisponible', modele, e);
    const erreur = e instanceof PrevisionsIndisponibles ? e.message : `${nomCompletModele(modele)} : prévisions momentanément indisponibles. Choisissez un autre modèle.`;
    return NextResponse.json({ erreur }, { status: 503 });
  }
}
