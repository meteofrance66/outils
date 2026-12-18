import { NextResponse } from 'next/server';
import { rateLimit } from '@/lib/rate-limit';
import { getSnapshot, obsConfigured } from '@/lib/obs/store';
import { versMonde } from '@/lib/carte-meteo/projection-france';
import { ZONES_NEIGE } from '@/lib/carte-meteo/zones-neige';
import { depStation } from '@/lib/carte-meteo/stations-bilan';
import type { ReponsePluieRelevee } from '@/lib/carte-meteo/pluie-relevee';

export const dynamic = 'force-dynamic';

/** Quatre jours : tout ce que garde la collecte des observations. */
const HEURES = 96;
/** Pluie horaire hors de ce que la France a connu : capteur défaillant, heure comptée comme manquante. */
const MAX_HORAIRE = 200;

/**
 * GET /api/carte-meteo/pluie-relevee/?massif=po : pluie relevée chaque heure, sur les quatre derniers jours, par les stations Météo-France
 * de la zone et de ses abords (massif : voir zones-neige.ts).
 */
export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'anon';
  if (!rateLimit(`pluie-relevee:${ip}`, 20, 60_000)) {
    return NextResponse.json({ erreur: 'Trop de requêtes. Réessayez dans une minute.' }, { status: 429, headers: { 'Retry-After': '60' } });
  }
  const massif = new URL(req.url).searchParams.get('massif');
  const zone = ZONES_NEIGE.find((z) => z.id === massif);
  if (!zone) return NextResponse.json({ erreur: 'Zone inconnue.' }, { status: 400 });
  if (!obsConfigured()) return NextResponse.json({ erreur: 'Observations non disponibles.' }, { status: 503 });

  const snap = await getSnapshot();
  // Dernière heure où une station a vraiment envoyé une pluie.
  let fin = 0;
  for (const liste of Object.values(snap.obs)) {
    for (let i = liste.length - 1; i >= 0; i--) {
      if (liste[i].rr1 == null) continue;
      fin = Math.max(fin, Date.parse(liste[i].time) || 0);
      break;
    }
  }
  if (!fin) return NextResponse.json({ erreur: 'Observations momentanément indisponibles.' }, { status: 503 });

  const heures = Array.from({ length: HEURES }, (_, k) => fin - (HEURES - 1 - k) * 3600_000);
  const indice = new Map(heures.map((t, k) => [t, k]));
  const marge = Math.max(25, 0.15 * (zone.boite.maxX - zone.boite.minX));
  const reponse: ReponsePluieRelevee = { heures: heures.map((t) => new Date(t).toISOString()), stations: [], rr: [] };
  for (const s of snap.stations) {
    if (s.lat == null || s.lon == null || s.kind === 'amateur') continue;
    const p = versMonde(s.lat, s.lon);
    if (p.x < zone.boite.minX - marge || p.x > zone.boite.maxX + marge || p.y < zone.boite.minY - marge || p.y > zone.boite.maxY + marge) continue;
    const rr: (number | null)[] = Array(HEURES).fill(null);
    let utile = false;
    for (const o of snap.obs[s.id] ?? []) {
      const k = indice.get(Date.parse(o.time));
      if (k == null || o.rr1 == null || o.rr1 < 0 || o.rr1 > MAX_HORAIRE) continue;
      rr[k] = Math.round(o.rr1 * 10) / 10;
      utile = true;
    }
    if (!utile) continue;
    reponse.stations.push([s.name, depStation(s.dept, s.lat), Math.round(s.lat * 1e4) / 1e4, Math.round(s.lon * 1e4) / 1e4, s.alt ?? null]);
    reponse.rr.push(rr);
  }
  // Heures mal couvertes aux deux bouts (collecte relancée récemment, dernière heure en cours d'arrivée) : pas de période sans données.
  const couverte = (k: number) => reponse.rr.filter((r) => r[k] != null).length >= Math.max(1, reponse.rr.length * 0.5);
  let a = 0;
  let b = HEURES - 1;
  while (a <= b && !couverte(a)) a++;
  while (b >= a && !couverte(b)) b--;
  if (a > b) return NextResponse.json({ erreur: 'Aucune pluie relevée pour cette zone.' }, { status: 503 });
  reponse.heures = reponse.heures.slice(a, b + 1);
  reponse.rr = reponse.rr.map((r) => r.slice(a, b + 1));
  return NextResponse.json(reponse, { headers: { 'Cache-Control': 'public, max-age=300' } });
}
