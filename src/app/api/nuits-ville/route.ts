import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { stationsClimat } from '@/lib/carte-meteo/fiche-climat-serveur';
import { calculerNuits } from '@/lib/carte-meteo/nuits-ville';
import { relevesStation } from '@/lib/carte-meteo/releves-jour-serveur';

export const dynamic = 'force-dynamic';

/** GET /api/nuits-ville/?station=66136001&annee=2026 : nuits tropicales d'une station, année par année ; sans `annee`, la dernière. */
export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`nuits-ville:${ip}`, 60, 60_000)) {
    return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  }
  const q = new URL(req.url).searchParams;
  const [id, annee] = [q.get('station') ?? '', q.get('annee')];
  if (!/^\d{8}$/.test(id) || (annee != null && !/^(1[89]|20)\d\d$/.test(annee))) return NextResponse.json({ erreur: 'Station ou année inconnue.' }, { status: 400 });
  try {
    const s = (await stationsClimat()).find((x) => x[0] === id);
    const nuits = s && calculerNuits({ id, nom: s[1], dep: s[2], alt: s[3] }, (await relevesStation(id)).tn, annee ? Number(annee) : null);
    if (!nuits) return NextResponse.json({ erreur: 'Pas assez de mesures de température pour cette station ou cette année. Choisissez une autre station.' }, { status: 404 });
    return NextResponse.json({ nuits }, { headers: { 'Cache-Control': 'public, max-age=1800' } });
  } catch (erreur) {
    console.error('Nuits tropicales d’une ville', erreur);
    return NextResponse.json({ erreur: 'Relevés de température momentanément indisponibles.' }, { status: 503 });
  }
}
