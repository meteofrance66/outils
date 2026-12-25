import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { stationsClimat } from '@/lib/carte-meteo/fiche-climat-serveur';
import { calculerBulles } from '@/lib/carte-meteo/bulles-annees';
import { relevesStation } from '@/lib/carte-meteo/releves-jour-serveur';

export const dynamic = 'force-dynamic';

/** GET /api/bulles-annees/?station=66136001&annee=2026 : température moyenne et pluie de chaque année d'une station ; sans `annee`, la dernière. */
export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`bulles-annees:${ip}`, 60, 60_000)) {
    return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  }
  const q = new URL(req.url).searchParams;
  const [id, annee] = [q.get('station') ?? '', q.get('annee')];
  if (!/^\d{8}$/.test(id) || (annee != null && !/^(1[89]|20)\d\d$/.test(annee))) return NextResponse.json({ erreur: 'Station ou année inconnue.' }, { status: 400 });
  try {
    const s = (await stationsClimat()).find((x) => x[0] === id);
    const bulles = s && calculerBulles({ id, nom: s[1], dep: s[2], alt: s[3] }, await relevesStation(id), annee ? Number(annee) : null);
    if (!bulles) return NextResponse.json({ erreur: 'Pas assez de mesures de température et de pluie pour cette station ou cette année. Choisissez une autre station.' }, { status: 404 });
    return NextResponse.json({ bulles }, { headers: { 'Cache-Control': 'public, max-age=1800' } });
  } catch (erreur) {
    console.error('Une bulle par année', erreur);
    return NextResponse.json({ erreur: 'Relevés momentanément indisponibles.' }, { status: 503 });
  }
}
