import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { obsConfigured } from '@/lib/obs/store';
import { donneesPresse } from '@/lib/carte-meteo/studio-presse-donnees';

export const dynamic = 'force-dynamic';

/** GET /api/studio-presse/?records=1 : seulement les records battus, pour la carte des maxi. GET /api/studio-presse/ : relevés, records battus et possibles, normales du mois et grandes marées, pour le tableau de bord du Studio Presse. */
export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`studio-presse:${ip}`, 30, 60_000)) {
    return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  }
  if (!obsConfigured()) return NextResponse.json({ erreur: 'Observations non disponibles.' }, { status: 503 });
  try {
    const donnees = await donneesPresse();
    if (!donnees) return NextResponse.json({ erreur: 'Observations momentanément indisponibles.' }, { status: 503 });
    const reponse = new URL(req.url).searchParams.has('records') ? { records: donnees.records } : donnees;
    return NextResponse.json(reponse, { headers: { 'Cache-Control': 'public, max-age=120' } });
  } catch (erreur) {
    console.error('Studio Presse', erreur);
    return NextResponse.json({ erreur: 'Données momentanément indisponibles.' }, { status: 503 });
  }
}
