import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { PERIODES_PLUIE } from '@/lib/carte-meteo/pluie-manque';
import { manquePluie } from '@/lib/carte-meteo/pluie-manque-serveur';

export const dynamic = 'force-dynamic';

/** GET /api/pluie-manque/?station=66136001&periode=sept|janv|12m|3m&annee=2026 : pluie cumulée d'une station, comparée à la normale et aux autres années ; sans `annee`, la dernière. */
export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`pluie-manque:${ip}`, 60, 60_000)) {
    return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  }
  const q = new URL(req.url).searchParams;
  const id = q.get('station') ?? '';
  const periode = PERIODES_PLUIE.find((p) => p.id === (q.get('periode') ?? 'sept'))?.id;
  const annee = q.get('annee');
  if (!/^\d{8}$/.test(id) || !periode || (annee != null && !/^(1[89]|20)\d\d$/.test(annee))) return NextResponse.json({ erreur: 'Station ou période inconnue.' }, { status: 400 });
  try {
    const manque = await manquePluie(id, periode, annee ? Number(annee) : null);
    if (!manque) return NextResponse.json({ erreur: 'Pas assez de mesures de pluie pour cette station ou cette période. Choisissez une autre station.' }, { status: 404 });
    return NextResponse.json({ manque }, { headers: { 'Cache-Control': 'public, max-age=1800' } });
  } catch (erreur) {
    console.error('Manque de pluie', erreur);
    return NextResponse.json({ erreur: 'Relevés de pluie momentanément indisponibles.' }, { status: 503 });
  }
}
