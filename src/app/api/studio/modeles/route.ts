import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { ErreurModele, enregistrerModele, lireEspace, noterProduction, quiEst, supprimerModele, viderHistorique } from '@/lib/studio/modeles-serveur';

export const dynamic = 'force-dynamic';

const PAS_DE_CACHE = { 'Cache-Control': 'no-store' };
const erreur = (texte: string, status: number) => NextResponse.json({ erreur: texte }, { status, headers: PAS_DE_CACHE });

async function visiteur() {
  const jar = await cookies();
  return quiEst((nom) => jar.get(nom)?.value);
}

/** GET /api/studio/modeles/ : modèles et dernières productions de l'espace du visiteur (son compte, ou l'espace commun). */
export async function GET(req: Request) {
  const qui = await visiteur();
  if (!qui) return erreur('Connectez-vous pour retrouver vos modèles.', 401);
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`studio-modeles:${ip}`, 60, 60_000)) return erreur('Trop de requêtes. Réessayez dans une minute.', 429);
  try {
    const e = await lireEspace(qui.cle);
    return NextResponse.json({ espace: qui.cle === 'commun' ? 'commun' : 'compte', nom: qui.nom, modeles: e.modeles, productions: e.productions.slice(0, 100) }, { headers: PAS_DE_CACHE });
  } catch (e) {
    console.error('Modèles du Studio', e);
    return erreur('Modèles momentanément indisponibles.', 503);
  }
}

/**
 * POST /api/studio/modeles/ : { action: 'enregistrer', modele, id? } | { action: 'supprimer', id } | { action: 'production', production }
 * | { action: 'vider-historique' }.
 */
export async function POST(req: Request) {
  // Seulement depuis les pages du site (un autre site ne peut pas écrire dans vos modèles avec vos cookies).
  const origine = req.headers.get('origin');
  if (origine && new URL(origine).host !== (req.headers.get('x-forwarded-host') ?? req.headers.get('host'))) return erreur('Origine refusée.', 403);
  const qui = await visiteur();
  if (!qui) return erreur('Connectez-vous pour enregistrer vos modèles.', 401);
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`studio-modeles-ecriture:${ip}`, 60, 60_000)) return erreur('Trop de requêtes. Réessayez dans une minute.', 429);
  const corps = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  try {
    switch (corps?.action) {
      case 'enregistrer':
        return NextResponse.json({ modele: await enregistrerModele(qui.cle, corps.modele, corps.id) }, { headers: PAS_DE_CACHE });
      case 'supprimer':
        await supprimerModele(qui.cle, corps.id);
        break;
      case 'production':
        await noterProduction(qui.cle, corps.production);
        break;
      case 'vider-historique':
        await viderHistorique(qui.cle);
        break;
      default:
        return erreur('Demande incorrecte.', 400);
    }
    return NextResponse.json({ ok: true }, { headers: PAS_DE_CACHE });
  } catch (e) {
    if (e instanceof ErreurModele) return erreur(e.message, 400);
    console.error('Modèles du Studio', e);
    return erreur('Enregistrement impossible pour le moment.', 503);
  }
}
