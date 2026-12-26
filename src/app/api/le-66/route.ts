import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { journee66 } from '@/lib/carte-meteo/le66-serveur';

export const dynamic = 'force-dynamic';

/** GET /api/le-66/?jour=hier|aujourdhui : maximales, minimales, rafales, pluie et variations des stations Météo-France des Pyrénées-Orientales. */
export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`le-66:${ip}`, 60, 60_000)) return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  try {
    const j = await journee66(new URL(req.url).searchParams.get('jour') === 'aujourdhui' ? 'aujourdhui' : 'hier');
    if (!j) return NextResponse.json({ erreur: 'Relevés du 66 momentanément indisponibles.' }, { status: 503 });
    return NextResponse.json(j, { headers: { 'Cache-Control': 'public, max-age=300' } });
  } catch (erreur) {
    console.error('Le 66 en chiffres', erreur);
    return NextResponse.json({ erreur: 'Relevés du 66 momentanément indisponibles.' }, { status: 503 });
  }
}
