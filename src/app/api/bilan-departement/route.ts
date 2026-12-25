import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { anneeParDefaut } from '@/lib/carte-meteo/bilan-departement';
import { bilanDepartement, dernierJourBilan } from '@/lib/carte-meteo/bilan-departement-serveur';

export const dynamic = 'force-dynamic';

/** GET /api/bilan-departement/?dep=66&annee=2026&mois=12 : bilan d'un département, une année (sans `mois`) ou un mois depuis 1959 ; sans `annee`, l'année en cours. */
export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`bilan-departement:${ip}`, 60, 60_000)) {
    return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  }
  const q = new URL(req.url).searchParams;
  const [dep, annee, mois] = [q.get('dep') ?? '66', q.get('annee'), q.get('mois')];
  if (!/^(\d{2}|2[AB])$/.test(dep) || (annee && !/^\d{4}$/.test(annee)) || (mois && !/^\d{1,2}$/.test(mois))) return NextResponse.json({ erreur: 'Demande incorrecte.' }, { status: 400 });
  try {
    const bilan = await bilanDepartement(dep, annee ? Number(annee) : anneeParDefaut(await dernierJourBilan()), mois ? Number(mois) : null);
    if (!bilan) return NextResponse.json({ erreur: 'Pas de bilan pour ce département ou cette période.' }, { status: 404 });
    return NextResponse.json({ bilan }, { headers: { 'Cache-Control': 'public, max-age=900' } });
  } catch (erreur) {
    console.error('Bilan de département', erreur);
    return NextResponse.json({ erreur: 'Bilans momentanément indisponibles.' }, { status: 503 });
  }
}
