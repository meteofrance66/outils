import { NextResponse } from 'next/server';
import { pluieDepartement } from '@/lib/carte-meteo/pluie-cumuls';

export const dynamic = 'force-dynamic';

/** GET /api/carte-meteo/pluie-cumuls/ : pluie quotidienne des 13 derniers mois des stations des Pyrénées-Orientales. */
export async function GET() {
  try {
    return NextResponse.json(await pluieDepartement('66'), { headers: { 'Cache-Control': 'public, max-age=1800' } });
  } catch (e) {
    console.error('Pluie cumulée', e);
    return NextResponse.json({ erreur: 'Relevés de pluie momentanément indisponibles.' }, { status: 503 });
  }
}
