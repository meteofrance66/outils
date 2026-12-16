import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { dernierReleveSix, getSix, getSnapshot, obsConfigured } from '@/lib/obs/store';
import { GRANDEURS_VEILLE, MODES_TEMPERATURE, temperaturesObservees, type JourneeTemperature, type ModeTemperature, type ReponseTemperature } from '@/lib/carte-meteo/obs-temperature';
import { veilleObservee } from '@/lib/carte-meteo/obs-veille';

export const dynamic = 'force-dynamic';

/** Réponse partagée entre visiteurs tant que les observations n'ont pas changé (une entrée par mode et par jour). */
const caches = new Map<string, { cle: string; reponse: ReponseTemperature }>();

/**
 * GET /api/carte-meteo/observations-temperature/?mode=direct|maxi|mini&jour=0|-1&journee=0-24|6-6 : température de chaque station Météo-France, du moment
 * (« direct ») ou la plus haute / la plus basse de la journée (aujourd'hui depuis 0 h, ou hier), pour l'affiche des températures observées.
 * ?mode=pluie|rafales|soleil : pluie, rafale maximale ou ensoleillement de la veille (6 h UTC → 6 h UTC), pour la même affiche ;
 * avec &jour=0, pluie ou rafales de la journée en cours, depuis minuit (heure de Paris).
 */
export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`observations-temperature:${ip}`, 30, 60_000)) {
    return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  }
  if (!obsConfigured()) return NextResponse.json({ erreur: 'Observations non disponibles.' }, { status: 503 });

  const url = new URL(req.url);
  const demande = url.searchParams.get('mode');
  const grandeur = GRANDEURS_VEILLE.find((g) => g === demande);
  const mode: ModeTemperature = MODES_TEMPERATURE.find((m) => m === demande) ?? 'direct';
  const jour = mode !== 'direct' && url.searchParams.get('jour') === '-1' ? -1 : 0;
  // Pluie, rafales : la veille par défaut, la journée en cours sur demande.
  const jourGrandeur = url.searchParams.get('jour') === '0' ? 0 : -1;
  // Maximales : journée de 0 h à 24 h (par défaut) ou de 6 h UTC à 6 h UTC (journée climatologique de Météo-France).
  const journee: JourneeTemperature = mode === 'maxi' && url.searchParams.get('journee') === '6-6' ? '6-6' : '0-24';

  try {
    const snap = await getSnapshot();
    // Les relevés 6 minutes arrivent plus souvent que les relevés horaires : ils font changer la réponse du jour même.
    const cle = `${snap.updatedAt}|${dernierReleveSix()}`;
    const nom = grandeur ? `${grandeur}|${jourGrandeur}` : `${mode}|${jour}|${journee}`;
    let cache = caches.get(nom);
    if (cache?.cle !== cle) {
      const reponse = grandeur ? veilleObservee(snap, getSix(), grandeur, jourGrandeur) : temperaturesObservees(snap, getSix(), mode, jour, journee);
      if (!reponse) return NextResponse.json({ erreur: 'Observations momentanément indisponibles.' }, { status: 503 });
      cache = { cle, reponse };
      caches.set(nom, cache);
    }
    return NextResponse.json(cache.reponse, { headers: { 'Cache-Control': 'public, max-age=300' } });
  } catch (erreur) {
    console.error('Observations des températures', erreur);
    return NextResponse.json({ erreur: 'Observations momentanément indisponibles.' }, { status: 503 });
  }
}
