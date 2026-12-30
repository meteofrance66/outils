import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { lireBranche } from '@/lib/carte-meteo/nouvel-an-branche';
import type { FichierPression } from '@/lib/carte-meteo/nouvel-an';

export const dynamic = 'force-dynamic';

/**
 * GET /api/nouvel-an-pression/ : la prévision « cartes de pression » du prochain 1er janvier (refaite deux fois par jour du 18 décembre
 * au 1er janvier) et les années mesurées, dont le 1er janvier qui vient de passer (analyse IFS provisoire), lues sur la branche
 * donnees-nouvel-an (.github/workflows/nouvel-an-pression.yml). Sans elle, la page garde le fichier livré avec le site.
 */
export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`nouvel-an-pression:${ip}`, 60, 60_000)) return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  const j = await lireBranche<Partial<FichierPression>>('nouvel-an-pression.json');
  const p = j?.prevision && typeof j.prevision.jour === 'string' && typeof j.prevision.indice === 'number' ? j.prevision : null;
  const annees = Array.isArray(j?.annees) && j.annees.every((x) => typeof x?.a === 'number' && typeof x.indice === 'number') ? j.annees : null;
  return NextResponse.json({ prevision: p, maj: j?.maj ?? null, annees }, { headers: { 'Cache-Control': 'public, max-age=600' } });
}
