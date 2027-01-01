import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { DEPARTEMENTS_FR } from '@/lib/carte-meteo/departements-fr';
import { estRegionConnue } from '@/lib/carte-meteo/regions-fr';
import { grandeZone } from '@/lib/carte-meteo/grandes-zones';
import { dansLaZone } from '@/lib/carte-meteo/zone-de-travail';
import { dansLieu } from '@/lib/carte-meteo/liste';
import { pleinesLunes } from '@/lib/carte-meteo/pleine-lune-serveur';

export const dynamic = 'force-dynamic';

/** GET /api/pleine-lune/?zone=france|reg:<région>|gz:<zone>|dep:<code> : les 3 prochaines pleines Lunes, lever dans les villes de la zone. */
export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`pleine-lune:${ip}`, 30, 60_000)) return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  const zone = new URL(req.url).searchParams.get('zone') || 'france';
  let chez = 'en France';
  if (zone.startsWith('dep:')) {
    const nom = DEPARTEMENTS_FR[zone.slice(4)];
    if (!nom) return NextResponse.json({ erreur: 'Zone inconnue.' }, { status: 404 });
    chez = dansLieu(dansLaZone('departement', nom));
  } else if (zone.startsWith('reg:')) {
    if (!estRegionConnue(zone.slice(4))) return NextResponse.json({ erreur: 'Zone inconnue.' }, { status: 404 });
    chez = dansLaZone('region', zone.slice(4));
  } else if (zone.startsWith('gz:')) {
    const g = grandeZone(zone.slice(3));
    if (!g) return NextResponse.json({ erreur: 'Zone inconnue.' }, { status: 404 });
    chez = dansLaZone('region', g.nom);
  } else if (zone !== 'france') return NextResponse.json({ erreur: 'Zone inconnue.' }, { status: 404 });
  try {
    const lunes = await pleinesLunes(zone, chez);
    if (!lunes.length) return NextResponse.json({ erreur: 'Aucune pleine Lune trouvée.' }, { status: 500 });
    return NextResponse.json({ lunes }, { headers: { 'Cache-Control': 'public, max-age=1800' } });
  } catch (e) {
    console.error('[pleine-lune]', (e as Error).message);
    return NextResponse.json({ erreur: 'Calcul momentanément indisponible.' }, { status: 500 });
  }
}
