import { NextResponse } from 'next/server';
import { lireRisque, type FichierRisque } from '@/lib/carte-meteo/risque-tempete';
import { rateLimit } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

const SOURCE = process.env.RISQUE_TEMPETE_URL || 'https://data.alertes-meteo.com/risque-tempete/index.json';
const DUREE = 30 * 60_000;
let garde: { lu: number; fichier: FichierRisque } | null = null;

/** GET /api/risque-tempete/ : probabilité de rafales sur 3, 5, 7 et 10 jours (ensemble du CEP, préparé deux fois par jour sur le VPS). */
export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`risque-tempete:${ip}`, 60, 60_000)) return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  if (!garde || Date.now() - garde.lu > DUREE) {
    try {
      const r = await fetch(SOURCE, { cache: 'no-store', signal: AbortSignal.timeout(15_000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const fichier = lireRisque(await r.json(), Date.now());
      if (!fichier) throw new Error('fichier incomplet ou trop ancien');
      garde = { lu: Date.now(), fichier };
    } catch (erreur) {
      console.error('Risque de tempête', erreur);
      // La version précédente reste bonne : nouvel essai dans cinq minutes.
      if (!garde) return NextResponse.json({ erreur: 'Le risque de tempête est momentanément indisponible.' }, { status: 503 });
      garde.lu = Date.now() - DUREE + 5 * 60_000;
    }
  }
  if (Date.now() - Date.parse(garde.fichier.run) > 40 * 3_600_000) return NextResponse.json({ erreur: 'Le risque de tempête n’a pas pu être mis à jour. Réessayez plus tard.' }, { status: 503 });
  return NextResponse.json(garde.fichier, { headers: { 'Cache-Control': 'public, max-age=900' } });
}
