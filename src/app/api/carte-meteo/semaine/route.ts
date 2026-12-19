import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { CODES_DEPARTEMENTS } from '@/lib/carte-meteo/previsions-modeles';
import { CHOIX_SEMAINE, previsionsSemaine, type ChoixSemaine } from '@/lib/carte-meteo/semaine';

export const dynamic = 'force-dynamic';

/**
 * GET /api/carte-meteo/semaine/?dep=66[&modele=melange|tous|arome|harmonie|arpege|cep|gfs|aifs|icon|ukmo|…]
 * Prévisions des 7 prochains jours pour les villes d'un département (mini, maxi, pluie, rafale et sa direction, picto),
 * pour l'affiche « Météo de la semaine » d'Actu. Par défaut, mélange des modèles selon l'échéance (les modèles fins d'abord).
 */
const cache = new Map<string, { quand: number; donnees: unknown }>();

export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`semaine:${ip}`, 20, 60_000)) {
    return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  }
  const url = new URL(req.url);
  const dep = url.searchParams.get('dep') ?? '66';
  if (!CODES_DEPARTEMENTS.includes(dep)) return NextResponse.json({ erreur: 'Département inconnu.' }, { status: 400 });
  const demande = url.searchParams.get('modele') ?? 'melange';
  const choix: ChoixSemaine = (CHOIX_SEMAINE as string[]).includes(demande) ? (demande as ChoixSemaine) : 'melange';

  const cle = `${dep}|${choix}`;
  const memo = cache.get(cle);
  if (memo && Date.now() - memo.quand < 15 * 60_000) return NextResponse.json(memo.donnees, { headers: { 'Cache-Control': 'private, max-age=300' } });
  try {
    const donnees = { dep, modele: choix, ...(await previsionsSemaine(dep, choix)) };
    cache.set(cle, { quand: Date.now(), donnees });
    if (cache.size > 60) cache.delete(cache.keys().next().value!);
    return NextResponse.json(donnees, { headers: { 'Cache-Control': 'private, max-age=300' } });
  } catch (e) {
    console.error('Prévisions de la semaine', e);
    return NextResponse.json({ erreur: 'Prévisions momentanément indisponibles.' }, { status: 503 });
  }
}
