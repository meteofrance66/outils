import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { ErreurCams, previsionCams } from '@/lib/pollution/cams';

export const dynamic = 'force-dynamic';
// La première demande du jour attend jusqu'à 20 s que Copernicus réponde avant de renvoyer « en préparation ».
export const maxDuration = 60;

/**
 * GET /api/pollution/cams/ : prévision de la qualité de l'air par commune sur 4 jours, d'après Copernicus (CAMS Europe, ensemble),
 * indice calculé avec les seuils de l'indice ATMO. 202 tant que le fichier du jour est en préparation chez Copernicus.
 */
export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`pollution-cams:${ip}`, 20, 60_000)) {
    return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  }
  try {
    return NextResponse.json(await previsionCams(), { headers: { 'Cache-Control': 'public, max-age=600' } });
  } catch (e) {
    const motif = e instanceof ErreurCams ? e.motif : 'indisponible';
    if (motif === 'en_preparation') return NextResponse.json({ erreur: (e as Error).message, motif }, { status: 202, headers: { 'Retry-After': '30', 'Cache-Control': 'no-store' } });
    const erreur =
      motif === 'non_configure'
        ? 'La clé Copernicus n’est pas configurée sur le serveur.'
        : motif === 'refuse'
          ? `Copernicus refuse l’accès : ${(e as Error).message}`
          : 'Prévision Copernicus momentanément indisponible. Réessayez plus tard.';
    return NextResponse.json({ erreur, motif }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
