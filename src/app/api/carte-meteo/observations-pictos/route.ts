import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { dernierReleveSix, getSix, getSnapshot, obsConfigured } from '@/lib/obs/store';
import { PERIODES_OBS, pictosDirect, pictosObservations, type PeriodeObs, type ReponsePictos } from '@/lib/carte-meteo/obs-pictos';

export const dynamic = 'force-dynamic';

/** Réponse partagée entre visiteurs tant que les observations n'ont pas changé (une entrée par jour et période). */
const caches = new Map<string, { cle: string; reponse: ReponsePictos }>();

/**
 * GET /api/carte-meteo/observations-pictos/?jour=0|-1&periode=direct|matin|apres-midi|journee : temps relevé par les stations Météo-France
 * en ce moment (« direct », aujourd'hui seulement) ou pendant la période (températures, rafales, pluie, ciel déduit de l'ensoleillement),
 * pour la carte des observations en pictos.
 */
export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`observations-pictos:${ip}`, 30, 60_000)) {
    return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  }
  if (!obsConfigured()) return NextResponse.json({ erreur: 'Observations non disponibles.' }, { status: 503 });

  const url = new URL(req.url);
  const demandee = url.searchParams.get('periode');
  const periode: PeriodeObs = PERIODES_OBS.find((p) => p === demandee) ?? 'direct';
  const jour = periode !== 'direct' && url.searchParams.get('jour') === '-1' ? -1 : 0;

  try {
    const snap = await getSnapshot();
    // Le direct suit aussi les relevés 6 minutes, qui arrivent plus souvent que les relevés horaires.
    const cle = periode === 'direct' ? `${snap.updatedAt}|${dernierReleveSix()}` : `${snap.updatedAt}`;
    const nom = `${jour}|${periode}`;
    let cache = caches.get(nom);
    if (cache?.cle !== cle) {
      const reponse = periode === 'direct' ? pictosDirect(snap, getSix()) : pictosObservations(snap, jour, periode);
      if (!reponse) return NextResponse.json({ erreur: 'Observations momentanément indisponibles.' }, { status: 503 });
      cache = { cle, reponse };
      caches.set(nom, cache);
    }
    return NextResponse.json(cache.reponse, { headers: { 'Cache-Control': 'public, max-age=300' } });
  } catch (erreur) {
    console.error('Observations en pictos', erreur);
    return NextResponse.json({ erreur: 'Observations momentanément indisponibles.' }, { status: 503 });
  }
}
