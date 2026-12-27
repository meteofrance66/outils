import { NextResponse } from 'next/server';
import { ALTITUDES_PALMARES, DEBUTS_PALMARES, type FichierPalmares } from '@/lib/carte-meteo/palmares';
import { rateLimit } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

const SOURCE = process.env.PALMARES_URL || 'https://data.alertes-meteo.com/palmares';
const DUREE = 30 * 60_000;
/** Fichiers gardés en mémoire : les derniers demandés. */
const NB_GARDES = 16;
const gardes = new Map<string, { lu: number; fichier: FichierPalmares }>();

/** GET /api/palmares/?mois=1..12&alt=2200|1500|800|300&depuis=0|1950… : températures les plus hautes et les plus basses de ce mois, par département (Météo-France, préparé chaque matin sur le VPS). */
export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`palmares:${ip}`, 60, 60_000)) return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  const q = new URL(req.url).searchParams;
  const mois = Number(q.get('mois'));
  const alt = Number(q.get('alt') ?? ALTITUDES_PALMARES[0][0]);
  const depuis = Number(q.get('depuis') ?? 0);
  if (!Number.isInteger(mois) || mois < 1 || mois > 12) return NextResponse.json({ erreur: 'Mois inconnu.' }, { status: 400 });
  if (!ALTITUDES_PALMARES.some(([a]) => a === alt) || !DEBUTS_PALMARES.includes(depuis)) return NextResponse.json({ erreur: 'Réglage inconnu.' }, { status: 400 });
  const nom = `${String(mois).padStart(2, '0')}${alt === ALTITUDES_PALMARES[0][0] && !depuis ? '' : `-${alt}-${depuis}`}`;
  let garde = gardes.get(nom);
  if (!garde || Date.now() - garde.lu > DUREE) {
    try {
      const r = await fetch(`${SOURCE}/${nom}.json`, { cache: 'no-store', signal: AbortSignal.timeout(15_000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const { fin, stations, x, n, xs, ns } = (await r.json()) as FichierPalmares;
      if (!fin || !(Object.keys(x ?? {}).length > 80) || !n) throw new Error('fichier incomplet');
      garde = { lu: Date.now(), fichier: { fin, stations, x, n, xs, ns } };
      gardes.delete(nom);
      gardes.set(nom, garde);
      if (gardes.size > NB_GARDES) gardes.delete(gardes.keys().next().value!);
    } catch (erreur) {
      console.error('Palmarès des températures', erreur);
      // La version précédente reste bonne : nouvel essai dans cinq minutes.
      if (!garde) return NextResponse.json({ erreur: 'Palmarès momentanément indisponible.' }, { status: 503 });
      garde.lu = Date.now() - DUREE + 5 * 60_000;
    }
  }
  return NextResponse.json(garde.fichier, { headers: { 'Cache-Control': 'public, max-age=900' } });
}
