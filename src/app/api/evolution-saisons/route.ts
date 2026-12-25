import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { chargerMois } from '@/lib/graph/annees';
import { calculerEvolution } from '@/lib/carte-meteo/evolution-saisons';

export const dynamic = 'force-dynamic';

/** GET /api/evolution-saisons/?zone=FR|reg:<région>|dep:<code>&mesure=t|r : chaque saison depuis 1959 ; 202 tant que le premier calcul n'est pas fini. */
export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`evolution-saisons:${ip}`, 60, 60_000)) {
    return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  }
  const q = new URL(req.url).searchParams;
  const [zone, mesure] = [q.get('zone') ?? 'dep:66', q.get('mesure') ?? 't'];
  if (mesure !== 't' && mesure !== 'r') return NextResponse.json({ erreur: 'Demande incorrecte.' }, { status: 400 });
  try {
    const r = await chargerMois(zone);
    if (!('mois' in r)) return NextResponse.json({ calcul: true }, { status: 202, headers: { 'Cache-Control': 'no-store' } });
    const evolution = r.mois && calculerEvolution(r.mois, zone, mesure);
    if (!evolution) return NextResponse.json({ erreur: 'Pas assez de mesures depuis 1959 pour ce département. Choisissez plutôt sa région.' }, { status: 404 });
    return NextResponse.json({ evolution }, { headers: { 'Cache-Control': 'public, max-age=1800' } });
  } catch (erreur) {
    console.error('Évolution des saisons', erreur);
    return NextResponse.json({ erreur: 'Relevés mensuels momentanément indisponibles.' }, { status: 503 });
  }
}
