import 'server-only';
import { jourParis } from './obs-pictos';
import type { FichierSolaire } from './production-solaire';

/** Fichier préparé chaque matin sur le serveur de données (scripts/soleil-prevu). */
const ADRESSE = process.env.SOLEIL_PREVU_URL || 'https://data.alertes-meteo.com/soleil-prevu/index.json';
const VALIDITE = 20 * 60_000;
/** Jours encore à venir : dès 15 h, la journée solaire est presque finie. */
export function encoreUtile(f: FichierSolaire, maintenant: number): FichierSolaire | null {
  const debut = jourParis(maintenant + 9 * 3_600_000);
  const garder = f.jours.map((j, k) => [j, k] as const).filter(([j]) => j >= debut).map(([, k]) => k);
  const bon = Array.isArray(f.points) && f.points.length > 1000 && f.points.every((p) => p[5].length === f.jours.length && p[6].length === f.jours.length);
  if (!garder.length || !bon) return null;
  return { ...f, jours: garder.map((k) => f.jours[k]), points: f.points.map(([a, b, c, d, e, sol, kwh]) => [a, b, c, d, e, garder.map((k) => sol[k]), garder.map((k) => kwh[k])]) };
}
let garde: { a: number; f: FichierSolaire } | null = null;
let lecture: Promise<FichierSolaire> | null = null;
export async function productionPrevue(): Promise<FichierSolaire | null> {
  if (!garde || Date.now() - garde.a > VALIDITE) {
    lecture ??= fetch(ADRESSE, { cache: 'no-store', signal: AbortSignal.timeout(15_000) })
      .then(async (r) => {
        if (!r.ok) throw new Error(`production solaire : HTTP ${r.status}`);
        return (await r.json()) as FichierSolaire;
      })
      .then((f) => (garde = { a: Date.now(), f }).f)
      .finally(() => {
        lecture = null;
      });
    await lecture.catch((e) => {
      if (!garde) throw e;
      console.error('Production solaire', e);
      garde.a = Date.now() - VALIDITE + 5 * 60_000;
    });
  }
  return encoreUtile(garde!.f, Date.now());
}
