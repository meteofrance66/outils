import 'server-only';
import { gunzipSync } from 'node:zlib';
import { anneesStation, telecharger } from './fiche-climat-serveur';
import { caseDuJour } from './pluie-manque';

/** Pluie, températures la plus basse et la plus haute de chaque jour d'une station, toutes ses années (manque de pluie, nuits tropicales, une bulle par année) : un petit fichier par an sur data.alertes-meteo.com. Seules les deux dernières années sont relues. */
/** Une valeur par case de l'année (366, voir caseDuJour), en dixièmes ; null : pas de mesure. */
export type AnneeReleves = (number | null)[];
export type SerieStation = Map<number, AnneeReleves>;
export interface RelevesStation { rr: SerieStation; tn: SerieStation; tx: SerieStation }
interface Jour { date: string; rr?: number | null; tn?: number | null; tx?: number | null }
const LIMITES = { rr: [0, 1000], tn: [-60, 50], tx: [-60, 60] } as const;
const VALIDITE = 3 * 3_600_000;
const MAX_STATIONS = 60;
const LECTURES = 12;
type Garde = { a: number; p: Promise<RelevesStation> };
const stations = new Map<string, Garde>();

export function lireAnnee(jours: Jour[], annee: number, champ: keyof typeof LIMITES = 'rr'): AnneeReleves {
  const l: AnneeReleves = new Array(366).fill(null);
  const [min, max] = LIMITES[champ];
  for (const j of jours) {
    const v = j[champ];
    if (typeof v === 'number' && v >= min && v < max && j.date.startsWith(`${annee}-`)) l[caseDuJour(j.date) % 366] = Math.round(v * 10);
  }
  return l;
}

async function charger(id: string, avant?: RelevesStation): Promise<RelevesStation> {
  const annees = await anneesStation(id);
  const recentes = new Date().getUTCFullYear() - 1;
  const garder = (s?: SerieStation): SerieStation => new Map([...(s ?? [])].filter(([a]) => a < recentes));
  const releves: RelevesStation = { rr: garder(avant?.rr), tn: garder(avant?.tn), tx: garder(avant?.tx) };
  const aLire = annees.filter((a) => !releves.rr.has(a) && !releves.tn.has(a) && !releves.tx.has(a));
  let suivant = 0;
  await Promise.all(
    Array.from({ length: LECTURES }, async () => {
      while (suivant < aLire.length) {
        const a = aLire[suivant++];
        const lire = async () => JSON.parse(gunzipSync(await telecharger(`stations/${id}/${a}.json.gz`)).toString('utf8')) as { days: Jour[] };
        const f = await lire().catch(lire);
        for (const champ of ['rr', 'tn', 'tx'] as const) {
          const l = lireAnnee(f.days, a, champ);
          if (l.some((v) => v != null)) releves[champ].set(a, l);
        }
      }
    }),
  );
  return releves;
}

export function relevesStation(id: string): Promise<RelevesStation> {
  const g = stations.get(id);
  if (g && Date.now() - g.a < VALIDITE) return g.p;
  const p = g ? g.p.catch(() => undefined).then((avant) => charger(id, avant)) : charger(id);
  // En panne : les relevés d'avant servent encore dix minutes.
  const garde: Garde = {
    a: Date.now(),
    p: p.catch((e) => {
      if (!g) throw e;
      garde.a = Date.now() - VALIDITE + 600_000;
      return g.p;
    }),
  };
  garde.p.catch(() => stations.delete(id));
  stations.delete(id);
  if (stations.size >= MAX_STATIONS) stations.delete(stations.keys().next().value!);
  stations.set(id, garde);
  return garde.p;
}
