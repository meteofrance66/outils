import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { DEBUT_RETRO, JOURS_MAX_RETRO, type TypeRetro, type ZoneRetro } from '@/lib/carte-meteo/retro';
import { retroServeur } from '@/lib/carte-meteo/retro-serveur';

export const dynamic = 'force-dynamic';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TYPES = new Set(['froid', 'chaleur', 'pluie', 'neige', 'verglas', 'temperature']);
const ZONES = new Set(['france', 'sud', 'mediterranee', 'occitanie', 'po']);

/** GET /api/retro/?type=froid|chaleur|pluie|neige|verglas|temperature&du=AAAA-MM-JJ&au=AAAA-MM-JJ&zone=france|occitanie|po : rétrospective d'un épisode (grille SIM2 et stations). */
export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`retro:${ip}`, 20, 60_000)) return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  const q = new URL(req.url).searchParams;
  const [type, zone, du, au] = [q.get('type') ?? '', q.get('zone') ?? 'france', q.get('du') ?? '', q.get('au') ?? ''];
  const jours = (Date.parse(au) - Date.parse(du)) / 86_400_000 + 1;
  if (!TYPES.has(type) || !ZONES.has(zone) || !DATE.test(du) || !DATE.test(au) || du < DEBUT_RETRO || !(jours >= 1) || jours > JOURS_MAX_RETRO)
    return NextResponse.json({ erreur: `Choisissez un type, une zone et des dates depuis 1959 (${JOURS_MAX_RETRO} jours au plus).` }, { status: 400 });
  try {
    const d = await retroServeur(type as TypeRetro, du, au, zone as ZoneRetro);
    return NextResponse.json(d, { headers: { 'Cache-Control': 'public, max-age=3600' } });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ erreur: 'Données de l’épisode momentanément indisponibles. Réessayez plus tard.' }, { status: 503 });
  }
}
