import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { ErreurAtmo, indicesAtmo } from '@/lib/pollution/atmo';

export const dynamic = 'force-dynamic';

/** GET /api/pollution/atmo/ : indice ATMO (qualité de l'air) de chaque commune pour aujourd'hui et demain, d'après Atmo France. */
export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`pollution-atmo:${ip}`, 20, 60_000)) {
    return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  }
  try {
    const reponse = await indicesAtmo();
    return NextResponse.json(reponse, { headers: { 'Cache-Control': 'public, max-age=300' } });
  } catch (e) {
    const motif = e instanceof ErreurAtmo ? e.motif : 'indisponible';
    console.error('Indice ATMO indisponible', motif, (e as Error).message);
    const erreur =
      motif === 'non_configure'
        ? 'Les identifiants Atmo France ne sont pas configurés sur le serveur.'
        : motif === 'refuse'
          ? 'Atmo France refuse l’accès (identifiants ou autorisation de l’API).'
          : 'Indices ATMO momentanément indisponibles. Réessayez dans quelques minutes.';
    return NextResponse.json({ erreur, motif }, { status: 503 });
  }
}
