import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { nuitPrevue } from '@/lib/carte-meteo/confort-nuit-serveur';

export const dynamic = 'force-dynamic';

/** GET /api/confort-nuit/?jour=AAAA-MM-JJ : température de la nuit qui commence ce jour-là, prévue par Météo-France, un point par carré d’environ 10 km. */
export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`confort-nuit:${ip}`, 60, 60_000)) return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  try {
    const prevu = await nuitPrevue((new URL(req.url).searchParams.get('jour') ?? '').slice(0, 10));
    if (!prevu) return NextResponse.json({ erreur: 'Prévision momentanément indisponible.' }, { status: 503 });
    return NextResponse.json(prevu, { headers: { 'Cache-Control': 'public, max-age=600' } });
  } catch (erreur) {
    console.error('Confort de la nuit', erreur);
    return NextResponse.json({ erreur: 'Prévision momentanément indisponible.' }, { status: 503 });
  }
}
