import { NextResponse } from 'next/server';
import { chargerAnnees } from '@/lib/graph/annees';

export const dynamic = 'force-dynamic';

/**
 * GET /api/graph/annees/?zone=FR|reg:<région>|dep:<code> : températures moyennes et cumuls de pluie annuels de la zone (depuis 1900),
 * pour les classements des années les plus chaudes, froides, pluvieuses et sèches. 202 { etat: 'calcul', avancement } tant que le
 * premier calcul (plusieurs minutes) n'est pas fini.
 */
export async function GET(req: Request) {
  const r = await chargerAnnees();
  if (!('resultat' in r)) {
    return NextResponse.json({ etat: 'calcul', avancement: r.erreur ? `${r.avancement} (erreur : ${r.erreur})` : r.avancement }, { status: 202, headers: { 'Cache-Control': 'no-store' } });
  }
  const cle = new URL(req.url).searchParams.get('zone') ?? 'FR';
  const zone = Object.hasOwn(r.resultat.zones, cle) ? r.resultat.zones[cle] : null;
  return NextResponse.json(zone ? { etat: 'pret', genere: r.resultat.genere, zone } : { etat: 'absente' }, { status: zone ? 200 : 404, headers: { 'Cache-Control': 'public, max-age=600' } });
}
