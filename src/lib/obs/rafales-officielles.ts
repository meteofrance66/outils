/**
 * Rafales maximales officielles (FXI), heure par heure, publiées chaque matin par Météo-France et rangées sur le VPS (scripts/rafales-officielles).
 * Le flux en direct (raf10) donne une rafale moyennée, environ un dixième plus faible : pour les heures déjà publiées, l'officielle la remplace.
 */
export interface RafalesOfficielles { maj: string; fin: string; debut: string; stations: Record<string, (number | null)[]> }

const SOURCE = process.env.RAFALES_OFFICIELLES_URL || 'https://data.alertes-meteo.com/rafales-officielles/index.json';
const H = 3600_000;

/** Pose les rafales officielles sur les heures relevées depuis `depuis` ; renvoie le nombre d'heures posées. */
export function poserOfficielles(rafH: Record<string, Record<string, number>>, f: RafalesOfficielles, connues: Set<string>, depuis: number): number {
  const debut = Date.parse(f.debut);
  let n = 0;
  if (Number.isNaN(debut)) return n;
  for (const [id, valeurs] of Object.entries(f.stations ?? {})) {
    if (!connues.has(id)) continue;
    valeurs.forEach((v, i) => {
      const t = debut + i * H;
      if (v == null || !(v >= 0 && v <= 320) || t < depuis) return;
      (rafH[id] ??= {})[new Date(t).toISOString()] = v;
      n++;
    });
  }
  return n;
}

export async function lireOfficielles(): Promise<RafalesOfficielles> {
  const r = await fetch(SOURCE, { cache: 'no-store', signal: AbortSignal.timeout(20_000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return (await r.json()) as RafalesOfficielles;
}
