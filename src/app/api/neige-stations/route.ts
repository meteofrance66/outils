import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { neigeStations } from '@/lib/carte-meteo/neige-stations-serveur';

export const dynamic = 'force-dynamic';

/** GET /api/neige-stations/ : neige mesurée dans les stations de ski, pour la carte « Combien de neige dans les stations ? ». */
export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`neige-stations:${ip}`, 60, 60_000)) return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  try {
    const mesures = await neigeStations();
    if (!mesures) return NextResponse.json({ erreur: 'Pas de relevé récent : les stations mesurent la neige de décembre à avril.' }, { status: 503 });
    return NextResponse.json(mesures, { headers: { 'Cache-Control': 'public, max-age=600' } });
  } catch (erreur) {
    console.error('Neige des stations', erreur);
    return NextResponse.json({ erreur: 'Données momentanément indisponibles.' }, { status: 503 });
  }
}
