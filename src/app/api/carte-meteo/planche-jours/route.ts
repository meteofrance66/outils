import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { aujourdhuiParis } from '@/lib/carte-meteo/previsions-modeles';
import { chargerPlancheDemain } from '@/lib/carte-meteo/planche-demain';

/**
 * GET /api/carte-meteo/planche-jours/ : prévisions CEP des 96 départements, d'aujourd'hui à J+8, pour la planche « une carte par
 * jour » et les cartes en couleurs de /outils/carte-meteo. Lues seulement quand on ouvre ces blocs (la page s'affiche plus vite).
 */
export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`carte-meteo-planche:${ip}`, 10, 60_000)) {
    return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  }
  const aujourdhui = aujourdhuiParis();
  try {
    const donnees = await chargerPlancheDemain(aujourdhui);
    return NextResponse.json({ aujourdhui, ...donnees }, { headers: { 'Cache-Control': 'public, max-age=300' } });
  } catch (e) {
    console.error('Carte météo : planche de 2 et 4 jours indisponible', e);
    return NextResponse.json({ erreur: 'Prévisions du CEP momentanément indisponibles. Réessayez dans quelques minutes.' }, { status: 503 });
  }
}
