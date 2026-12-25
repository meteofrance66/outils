import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { calculerEnergie, MODES_ENERGIE } from '@/lib/carte-meteo/chauffage';
import { stationsClimat } from '@/lib/carte-meteo/fiche-climat-serveur';
import { relevesStation } from '@/lib/carte-meteo/releves-jour-serveur';

export const dynamic = 'force-dynamic';

/** GET /api/chauffage/?station=66136001&mode=chauffage|climatisation&annee=2026 : besoin de chauffage (depuis septembre) ou de climatisation (depuis janvier) d'une ville, comparé à la normale et aux autres années. */
export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`chauffage:${ip}`, 60, 60_000)) {
    return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  }
  const q = new URL(req.url).searchParams;
  const [id, annee] = [q.get('station') ?? '', q.get('annee')];
  const mode = MODES_ENERGIE.find((m) => m.id === (q.get('mode') ?? 'chauffage'))?.id;
  if (!/^\d{8}$/.test(id) || !mode || (annee != null && !/^(1[89]|20)\d\d$/.test(annee))) return NextResponse.json({ erreur: 'Station ou année inconnue.' }, { status: 400 });
  try {
    const s = (await stationsClimat()).find((x) => x[0] === id);
    const releves = s && (await relevesStation(id));
    const energie = releves ? calculerEnergie({ id, nom: s[1], dep: s[2], alt: s[3] }, mode, releves.tn, releves.tx, annee ? Number(annee) : null) : null;
    if (energie === 'rare') return NextResponse.json({ erreur: 'Ici, les journées assez chaudes pour climatiser sont trop rares. Choisissez une autre station.' }, { status: 404 });
    if (!energie) return NextResponse.json({ erreur: 'Pas assez de mesures de température pour cette station ou cette année. Choisissez une autre station.' }, { status: 404 });
    return NextResponse.json({ energie }, { headers: { 'Cache-Control': 'public, max-age=1800' } });
  } catch (erreur) {
    console.error('Chauffage et climatisation', erreur);
    return NextResponse.json({ erreur: 'Relevés de température momentanément indisponibles.' }, { status: 503 });
  }
}
