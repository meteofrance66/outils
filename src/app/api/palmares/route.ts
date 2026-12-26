import { NextResponse } from 'next/server';
import type { FichierPalmares } from '@/lib/carte-meteo/palmares';
import { rateLimit } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

const SOURCE = process.env.PALMARES_URL || 'https://data.alertes-meteo.com/palmares';
const DUREE = 30 * 60_000;
const gardes = new Map<number, { lu: number; fichier: FichierPalmares }>();

/** GET /api/palmares/?mois=1..12 : températures les plus hautes et les plus basses de ce mois, par département (Météo-France, préparé chaque matin sur le VPS). */
export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`palmares:${ip}`, 60, 60_000)) return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  const mois = Number(new URL(req.url).searchParams.get('mois'));
  if (!Number.isInteger(mois) || mois < 1 || mois > 12) return NextResponse.json({ erreur: 'Mois inconnu.' }, { status: 400 });
  let garde = gardes.get(mois);
  if (!garde || Date.now() - garde.lu > DUREE) {
    try {
      const r = await fetch(`${SOURCE}/${String(mois).padStart(2, '0')}.json`, { cache: 'no-store', signal: AbortSignal.timeout(15_000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const { fin, stations, x, n } = (await r.json()) as FichierPalmares;
      if (!fin || !(Object.keys(x ?? {}).length > 80) || !n) throw new Error('fichier incomplet');
      garde = { lu: Date.now(), fichier: { fin, stations, x, n } };
      gardes.set(mois, garde);
    } catch (erreur) {
      console.error('Palmarès des températures', erreur);
      // La version précédente reste bonne : nouvel essai dans cinq minutes.
      if (!garde) return NextResponse.json({ erreur: 'Palmarès momentanément indisponible.' }, { status: 503 });
      garde.lu = Date.now() - DUREE + 5 * 60_000;
    }
  }
  return NextResponse.json(garde.fichier, { headers: { 'Cache-Control': 'public, max-age=900' } });
}
