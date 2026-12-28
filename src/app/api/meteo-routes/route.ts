import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { jourParis } from '@/lib/carte-meteo/obs-pictos';
import { grandsJours, prochainGrandJour } from '@/lib/carte-meteo/vacances';
import { routesPrevues } from '@/lib/carte-meteo/meteo-routes-serveur';

export const dynamic = 'force-dynamic';

/** GET /api/meteo-routes/ : ?jour=AAAA-MM-JJ&periode=matin : verglas, neige, brouillard, vent de côté et pluie prévus sur chaque tronçon de public/autoroutes.json. `vacances=1` : seulement les grands départs et retours des sept prochains jours. */
export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`meteo-routes:${ip}`, 60, 60_000)) return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  try {
    const q = new URL(req.url).searchParams;
    const vacances = q.get('vacances') === '1';
    // Dès 19 h, la carte passe au jour suivant.
    const jour = jourParis(Date.now() + 5 * 3_600_000);
    if (vacances && !grandsJours(jour, 6).length) return NextResponse.json({ erreur: prochainGrandJour(jour) }, { status: 404 });
    const prevu = await routesPrevues((q.get('jour') ?? '').slice(0, 10), (q.get('periode') ?? '').slice(0, 12), vacances);
    if (!prevu) return NextResponse.json({ erreur: 'Prévision momentanément indisponible.' }, { status: 503 });
    return NextResponse.json(prevu, { headers: { 'Cache-Control': 'public, max-age=600' } });
  } catch (erreur) {
    console.error('Météo des routes', erreur);
    return NextResponse.json({ erreur: 'Prévision momentanément indisponible.' }, { status: 503 });
  }
}
