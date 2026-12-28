import { NextResponse, type NextRequest } from 'next/server';
import { accesAutorise } from '@/lib/comptes';
import { CORPS_MAX, ErreurGif, lireCorps, recevoirMorceau } from '@/lib/gifs-partages';
import { rateLimit } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

const refus = (erreur: string, status: number) => NextResponse.json({ erreur }, { status, headers: { 'Cache-Control': 'no-store' } });

/** POST /api/gif/?nom=…&total=…&debut=…&code=… : un morceau d'un GIF à partager par un lien. Réservé aux personnes connectées au site. */
export async function POST(req: NextRequest) {
  if (!(await accesAutorise((nom) => req.cookies.get(nom)?.value))) return refus('Connectez-vous au site pour créer un lien.', 401);
  if (req.headers.get('content-type') !== 'application/json') return refus('Cette page a changé : rechargez-la, puis recommencez.', 415);
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`gif:${ip}`, 200, 60_000)) return refus('Trop de GIF envoyés. Réessayez dans une minute.', 429);
  if (Number(req.headers.get('content-length') ?? Infinity) > CORPS_MAX) return refus('Envoi du GIF incorrect.', 413);
  const q = new URL(req.url).searchParams;
  try {
    const { code, fichier } = await recevoirMorceau({ code: q.get('code') ?? '', debut: Number(q.get('debut')), total: Number(q.get('total')), nom: q.get('nom') ?? '', octets: lireCorps(await req.json().catch(() => null)) });
    return NextResponse.json({ code, chemin: fichier && `/gif/${fichier}` }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    if (e instanceof ErreurGif) return refus(e.message, 400);
    console.error('Lien d’un GIF', e);
    return refus('Le lien n’a pas pu être créé. Réessayez dans un instant.', 500);
  }
}
