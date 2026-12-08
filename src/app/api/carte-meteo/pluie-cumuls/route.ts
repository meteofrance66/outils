import { NextResponse } from 'next/server';
import { DEPARTEMENTS_FR } from '@/lib/carte-meteo/departements-fr';
import { pluieDepartement } from '@/lib/carte-meteo/pluie-cumuls';

export const dynamic = 'force-dynamic';

/** GET /api/carte-meteo/pluie-cumuls/?dep=66 : pluie quotidienne des 13 derniers mois des stations d'un département. */
export async function GET(req: Request) {
  const dep = new URL(req.url).searchParams.get('dep') ?? '66';
  // Liste fermée : le code entre dans l'adresse du fichier téléchargé.
  if (!Object.hasOwn(DEPARTEMENTS_FR, dep)) return NextResponse.json({ erreur: 'Département inconnu.' }, { status: 400 });
  try {
    return NextResponse.json(await pluieDepartement(dep), { headers: { 'Cache-Control': 'public, max-age=1800' } });
  } catch (e) {
    console.error('Pluie cumulée', e);
    return NextResponse.json({ erreur: 'Relevés de pluie momentanément indisponibles.' }, { status: 503 });
  }
}
