import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

/**
 * GET /api/nouvel-an-pression/ : la prévision « cartes de pression » du prochain 1er janvier, refaite deux fois par jour du 18 décembre
 * au 1er janvier par GitHub Actions (.github/workflows/nouvel-an-pression.yml) sur la branche donnees-nouvel-an du dépôt public.
 * Sans elle, la page garde le fichier livré avec le site (public/nouvel-an-pression.json).
 */
const SOURCE = 'https://raw.githubusercontent.com/meteofrance66/outils/donnees-nouvel-an/nouvel-an-pression.json';
let memoire: { t: number; prevision: unknown; maj: string | null } | null = null;

export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`nouvel-an-pression:${ip}`, 60, 60_000)) return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  if (!memoire || Date.now() - memoire.t > 30 * 60_000) {
    try {
      const r = await fetch(SOURCE, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const j = (await r.json()) as { maj?: string; prevision?: { jour?: string; indice?: number } | null };
      const p = j.prevision && typeof j.prevision.jour === 'string' && typeof j.prevision.indice === 'number' ? j.prevision : null;
      memoire = { t: Date.now(), prevision: p, maj: j.maj ?? null };
    } catch (erreur) {
      console.error('Nouvel An, pression', (erreur as Error).message);
      memoire = { t: Date.now() - 25 * 60_000, prevision: null, maj: null };
    }
  }
  return NextResponse.json({ prevision: memoire.prevision, maj: memoire.maj }, { headers: { 'Cache-Control': 'public, max-age=600' } });
}
