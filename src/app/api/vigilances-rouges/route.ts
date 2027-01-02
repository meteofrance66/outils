import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { vigilancesRouges, vigilancesRougesDuFichier } from '@/lib/carte-meteo/vigilances-rouges-serveur';
import type { ReponseVigilancesRouges } from '@/lib/carte-meteo/vigilances-rouges';

export const dynamic = 'force-dynamic';

/** Les cartes de vigilance sont publiées deux fois par jour, et plus en cas d'épisode : le résultat est gardé une heure. */
const DUREE = 3600_000;
let garde: { lu: number; reponse: ReponseVigilancesRouges } | null = null;
let enCours: Promise<ReponseVigilancesRouges> | null = null;

/**
 * GET /api/vigilances-rouges/ : épisodes de vigilance rouge de Météo-France depuis octobre 2001 (départements, phénomène, dates),
 * crues à part, jusqu'à la dernière carte publiée sur data.gouv.fr.
 */
export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`vigilances-rouges:${ip}`, 30, 60_000)) return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  if (!garde || Date.now() - garde.lu > DUREE) {
    try {
      if (!enCours) enCours = vigilancesRouges().finally(() => (enCours = null));
      const reponse = await enCours;
      // Des cartes récentes illisibles : nouvel essai dans dix minutes.
      garde = { lu: reponse.incomplet ? Date.now() - DUREE + 10 * 60_000 : Date.now(), reponse };
    } catch (erreur) {
      console.error('Vigilances rouges', erreur);
      // Les cartes récentes sont injoignables : le fichier du dépôt, puis un nouvel essai dans dix minutes.
      garde = { lu: Date.now() - DUREE + 10 * 60_000, reponse: garde && !garde.reponse.incomplet ? garde.reponse : vigilancesRougesDuFichier() };
    }
  }
  return NextResponse.json(garde.reponse, { headers: { 'Cache-Control': 'public, max-age=900' } });
}
