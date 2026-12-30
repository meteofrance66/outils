import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { previsionNouvelAn } from '@/lib/carte-meteo/nouvel-an-serveur';
import { lireBranche } from '@/lib/carte-meteo/nouvel-an-branche';
import type { FichierNouvelAn } from '@/lib/carte-meteo/nouvel-an';

export const dynamic = 'force-dynamic';

/** GET /api/nouvel-an/ : vent, pluie et neige en montagne prévus le 1er janvier qui vient (du 18 décembre au 1er janvier), pour l’indice de perturbation. */
export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`nouvel-an:${ip}`, 60, 60_000)) return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  // Stations : le 1er janvier qui vient de passer, ajouté début janvier sur la branche donnees-nouvel-an (.github/workflows/nouvel-an-mesures.yml).
  const branche = lireBranche<Partial<FichierNouvelAn>>('nouvel-an.json').then((j) => (Array.isArray(j?.annees) && j.annees.every((x) => typeof x?.a === 'number') ? j.annees : null));
  try {
    const prevision = await previsionNouvelAn();
    return NextResponse.json({ prevision, annees: await branche }, { headers: { 'Cache-Control': 'public, max-age=600' } });
  } catch (erreur) {
    console.error('Nouvel An', erreur);
    return NextResponse.json({ prevision: null, annees: await branche });
  }
}
