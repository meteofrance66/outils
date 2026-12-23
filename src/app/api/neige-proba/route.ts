import { NextResponse } from 'next/server';
import { chargerNeigeProba } from '@/lib/neige-proba';

// Fabriquée avec le site puis rafraîchie : si la source ne répond plus, la dernière version réussie reste servie.
export const dynamic = 'force-static';
export const revalidate = 900;

/** GET /api/neige-proba/ : probabilité de neige en Europe sur 10 jours (la carte de France est livrée avec la page). */
export async function GET() {
  const donnees = await chargerNeigeProba('europe');
  if (!donnees) return NextResponse.json({ erreur: 'La carte d’Europe n’est pas disponible pour le moment. Réessayez plus tard.' }, { status: 503 });
  return NextResponse.json(donnees);
}
