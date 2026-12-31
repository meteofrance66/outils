import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { ideesPosts, veilleThemes } from '@/lib/carte-meteo/idees-posts-serveur';

export const dynamic = 'force-dynamic';

/** GET /api/idees-posts/ : les idées de posts météo du jour (Pyrénées-Orientales, France, monde), avec leur texte. */
export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`idees-posts:${ip}`, 30, 60_000)) return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  try {
    // ?veille=1 : seulement les thèmes de la veille (nombres d'articles), pour le tableau de bord.
    if (new URL(req.url).searchParams.has('veille')) return NextResponse.json({ veille: await veilleThemes() }, { headers: { 'Cache-Control': 'public, max-age=300' } });
    return NextResponse.json(await ideesPosts(), { headers: { 'Cache-Control': 'public, max-age=60' } });
  } catch (erreur) {
    console.error('Idées de posts', erreur);
    return NextResponse.json({ erreur: 'Idées momentanément indisponibles.' }, { status: 503 });
  }
}
