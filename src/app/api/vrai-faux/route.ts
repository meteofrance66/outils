import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { chargerMois } from '@/lib/graph/annees';
import { DEPARTEMENTS_FR } from '@/lib/carte-meteo/departements-fr';
import { dansLaZone } from '@/lib/carte-meteo/zone-de-travail';
import { dansLieu } from '@/lib/carte-meteo/liste';
import { affirmationsVraiFaux } from '@/lib/carte-meteo/vrai-faux';

export const dynamic = 'force-dynamic';

/** « en France », « dans les Pyrénées-Orientales », « en Occitanie ». */
function chezZone(cle: string): string {
  if (cle.startsWith('dep:')) return dansLieu(dansLaZone('departement', cle === 'dep:20' ? 'Corse' : (DEPARTEMENTS_FR[cle.slice(4)] ?? cle.slice(4))));
  if (cle.startsWith('reg:')) return dansLaZone('region', cle.slice(4));
  return 'en France';
}

/** GET /api/vrai-faux/?zone=FR|reg:<région>|dep:<code> : affirmations « Vrai ou faux ? » du jour sur le climat de la zone. */
export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`vrai-faux:${ip}`, 30, 60_000)) return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  const cle = new URL(req.url).searchParams.get('zone') || 'FR';
  const r = await chargerMois(cle);
  if (!('mois' in r)) return NextResponse.json({ erreur: 'Séries en cours de calcul : réessayez dans quelques minutes.' }, { status: 503 });
  if (!r.mois) return NextResponse.json({ erreur: 'Zone inconnue.' }, { status: 404 });
  const jour = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
  const v = affirmationsVraiFaux(cle, chezZone(cle), r.mois, jour);
  if (!v) return NextResponse.json({ erreur: 'Pas assez de relevés dans cette zone.' }, { status: 404 });
  return NextResponse.json({ vraiFaux: v }, { headers: { 'Cache-Control': 'public, max-age=1800' } });
}
