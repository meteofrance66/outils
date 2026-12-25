import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { calculerSolaire, PERIODES_SOLAIRE } from '@/lib/carte-meteo/energie-solaire';
import { rayonnementStation } from '@/lib/carte-meteo/energie-solaire-serveur';
import { stationsClimat } from '@/lib/carte-meteo/fiche-climat-serveur';
import equipees from '@/lib/carte-meteo/rayonnement-stations.json';

export const dynamic = 'force-dynamic';

/** GET /api/energie-solaire/?station=66136001&periode=janv|12m|3m&annee=2026 : énergie solaire reçue au sol, comparée à la moyenne et aux autres années. */
export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`energie-solaire:${ip}`, 60, 60_000)) {
    return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  }
  const q = new URL(req.url).searchParams;
  const [id, annee] = [q.get('station') ?? '', q.get('annee')];
  const periode = PERIODES_SOLAIRE.find((p) => p.id === (q.get('periode') ?? 'janv'))?.id;
  if (!/^\d{8}$/.test(id) || !periode || (annee != null && !/^(19|20)\d\d$/.test(annee))) return NextResponse.json({ erreur: 'Station ou période inconnue.' }, { status: 400 });
  const lieu = (equipees as unknown as Record<string, [number, number] | undefined>)[id];
  if (!lieu) return NextResponse.json({ erreur: 'Cette station ne mesure pas l’énergie du soleil. Choisissez-en une autre.' }, { status: 404 });
  try {
    const s = (await stationsClimat()).find((x) => x[0] === id);
    const solaire = s ? calculerSolaire({ id, nom: s[1], dep: s[2], alt: s[3] }, lieu[0], await rayonnementStation(id), periode, annee ? Number(annee) : null) : null;
    if (solaire === 'douteux') return NextResponse.json({ erreur: 'Les mesures de cette station paraissent fausses sur cette période : son capteur est peut-être déréglé. Choisissez une autre période ou une autre station.' }, { status: 404 });
    if (!solaire) return NextResponse.json({ erreur: 'Il manque trop de mesures pour cette station ou cette période. Choisissez une autre période ou une autre station.' }, { status: 404 });
    return NextResponse.json({ solaire }, { headers: { 'Cache-Control': 'public, max-age=1800' } });
  } catch (erreur) {
    console.error('Énergie solaire', erreur);
    return NextResponse.json({ erreur: 'Mesures du soleil momentanément indisponibles.' }, { status: 503 });
  }
}
