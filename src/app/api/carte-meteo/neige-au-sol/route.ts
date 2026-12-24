import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { neigeAuSol } from '@/lib/neige-3d/sol-serveur';

export const dynamic = 'force-dynamic';

/** GET /api/carte-meteo/neige-au-sol/ : neige au sol des PO, de l'Aude et de l'Ariège (analyse SIM de Météo-France et stations), pour la neige en 3D. */
export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`carte-meteo-neige-au-sol:${ip}`, 20, 60_000)) {
    return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  }
  try {
    return NextResponse.json(await neigeAuSol(), { headers: { 'Cache-Control': 'public, max-age=600' } });
  } catch (e) {
    console.error('Neige au sol indisponible', e);
    return NextResponse.json({ erreur: 'Neige au sol momentanément indisponible.' }, { status: 503 });
  }
}
