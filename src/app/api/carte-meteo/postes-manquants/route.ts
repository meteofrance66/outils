import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { GRANDEURS_POSTE, postesManquants, valeurPoste, type PosteManquant, type ValeurPoste } from '@/lib/carte-meteo/postes-meteociel';

export const dynamic = 'force-dynamic';

export interface ReponsePostes {
  postes: PosteManquant[];
}
export interface ReponseValeursPostes {
  valeurs: ValeurPoste[];
}
const MAX_POSTES = 20;

/**
 * GET /api/carte-meteo/postes-manquants/ : postes absents des relevés Météo-France, lus sur Météo-Ciel.
 * ?codes=739,443&grandeur=rafales|pluie|direct|maxi&debut=ISO&fin=ISO : leur valeur sur la période de l'affiche (20 postes au plus).
 */
export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`postes-manquants:${ip}`, 30, 60_000)) return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429 });
  const q = new URL(req.url).searchParams;
  try {
    const demandes = q.get('codes');
    if (!demandes) return NextResponse.json({ postes: await postesManquants() } satisfies ReponsePostes);
    const grandeur = GRANDEURS_POSTE.find((g) => g === q.get('grandeur'));
    const debut = Date.parse(q.get('debut') ?? '');
    const fin = Date.parse(q.get('fin') ?? '');
    const codes = [...new Set(demandes.split(','))];
    if (!grandeur || !(fin > debut) || fin - debut > 26 * 3600_000 || codes.length > MAX_POSTES || !codes.every((c) => /^\d{1,8}$/.test(c))) {
      return NextResponse.json({ erreur: 'Demande incorrecte.' }, { status: 400 });
    }
    const valeurs: ValeurPoste[] = [];
    // Quatre postes à la fois : pas de rafale de requêtes vers Météo-Ciel.
    for (let i = 0; i < codes.length; i += 4) {
      valeurs.push(...(await Promise.all(codes.slice(i, i + 4).map((c) => valeurPoste(c, grandeur, debut, fin).catch((): ValeurPoste => ({ code: c, v: null, h: null, alt: null }))))));
    }
    return NextResponse.json({ valeurs } satisfies ReponseValeursPostes);
  } catch (erreur) {
    console.error('Postes manquants (Météo-Ciel)', erreur);
    return NextResponse.json({ erreur: 'Météo-Ciel momentanément indisponible.' }, { status: 503 });
  }
}
