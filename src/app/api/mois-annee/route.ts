import { promisify } from 'node:util';
import { gzip } from 'node:zlib';
import { NextResponse } from 'next/server';
import { moisDeZone } from '@/lib/carte-meteo/mois-annee-serveur';
import { rateLimit } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';
const compresser = promisify(gzip);

/** GET /api/mois-annee/?deps=66,11&leger=1 : température et pluie de chaque mois de l’année face à la normale (Météo-France, SIM) ; sans `deps`, toute la France ; `leger` : sans les carrés. */
export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`mois-annee:${ip}`, 60, 60_000)) return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  const url = new URL(req.url);
  const deps = url.searchParams.get('deps') ?? '';
  if (!/^((\d\d|2A|2B)(,(\d\d|2A|2B)){0,99})?$/.test(deps)) return NextResponse.json({ erreur: 'Zone inconnue.' }, { status: 400 });
  try {
    const r = await moisDeZone(deps ? new Set(deps.split(',')) : null, url.searchParams.has('leger'));
    if (!r) return NextResponse.json({ erreur: 'Zone inconnue.' }, { status: 404 });
    return new NextResponse(new Uint8Array(await compresser(JSON.stringify(r))), { headers: { 'Cache-Control': 'public, max-age=900', 'Content-Type': 'application/gzip' } });
  } catch (erreur) {
    console.error('Mois par mois', erreur);
    return NextResponse.json({ erreur: 'Bilan mois par mois momentanément indisponible.' }, { status: 503 });
  }
}
