import { NextResponse } from 'next/server';
import type { FichierNeige } from '@/lib/carte-meteo/derniere-neige';
import { rateLimit } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

const SOURCE = process.env.DERNIERE_NEIGE_URL || 'https://data.alertes-meteo.com/derniere-neige/index.json';
const DUREE = 30 * 60_000;
let garde: { lu: number; fichier: FichierNeige } | null = null;

/** GET /api/derniere-neige/ : dernier jour avec de la neige au sol, station par station (Météo-France, préparé chaque matin sur le VPS). */
export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`derniere-neige:${ip}`, 60, 60_000)) return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  if (!garde || Date.now() - garde.lu > DUREE) {
    try {
      const r = await fetch(SOURCE, { cache: 'no-store', signal: AbortSignal.timeout(15_000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const fichier = (await r.json()) as FichierNeige;
      if (!fichier.fin || !(fichier.stations?.length > 100)) throw new Error('fichier incomplet');
      garde = { lu: Date.now(), fichier };
    } catch (erreur) {
      console.error('Dernière neige', erreur);
      // La version précédente reste bonne : nouvel essai dans cinq minutes.
      if (!garde) return NextResponse.json({ erreur: 'Mesures de neige momentanément indisponibles.' }, { status: 503 });
      garde.lu = Date.now() - DUREE + 5 * 60_000;
    }
  }
  return NextResponse.json({ fin: garde.fichier.fin, stations: garde.fichier.stations }, { headers: { 'Cache-Control': 'public, max-age=900' } });
}
