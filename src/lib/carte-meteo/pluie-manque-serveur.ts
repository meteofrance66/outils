import 'server-only';
import { gunzipSync } from 'node:zlib';
import { anneesStation, stationsClimat, telecharger } from './fiche-climat-serveur';
import { calculerManque, caseDuJour, type AnneePluie, type ManquePluie, type PeriodePluie, type PluieStation } from './pluie-manque';

/** Pluie quotidienne d'une station, toutes ses années : un petit fichier par an sur data.alertes-meteo.com. Seules les deux dernières années sont relues. */
const VALIDITE = 3 * 3_600_000;
const MAX_STATIONS = 80;
const LECTURES = 12;
type Garde = { a: number; p: Promise<PluieStation> };
const stations = new Map<string, Garde>();

export function lireAnnee(jours: { date: string; rr?: number | null }[], annee: number): AnneePluie {
  const l: AnneePluie = new Array(366).fill(null);
  for (const j of jours) if (typeof j.rr === 'number' && j.rr >= 0 && j.rr < 1000 && j.date.startsWith(`${annee}-`)) l[caseDuJour(j.date) % 366] = Math.round(j.rr * 10);
  return l;
}

async function charger(id: string, avant?: PluieStation): Promise<PluieStation> {
  const annees = await anneesStation(id);
  const recentes = new Date().getUTCFullYear() - 1;
  const pluie: PluieStation = new Map([...(avant ?? [])].filter(([a]) => a < recentes));
  const aLire = annees.filter((a) => !pluie.has(a));
  let suivant = 0;
  await Promise.all(
    Array.from({ length: LECTURES }, async () => {
      while (suivant < aLire.length) {
        const a = aLire[suivant++];
        const lire = async () => JSON.parse(gunzipSync(await telecharger(`stations/${id}/${a}.json.gz`)).toString('utf8')) as { days: { date: string; rr?: number | null }[] };
        const f = await lire().catch(lire);
        const l = lireAnnee(f.days, a);
        if (l.some((v) => v != null)) pluie.set(a, l);
      }
    }),
  );
  return pluie;
}

function pluieStation(id: string): Promise<PluieStation> {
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

export async function manquePluie(id: string, periode: PeriodePluie, annee: number | null): Promise<ManquePluie | null> {
  const s = (await stationsClimat()).find((x) => x[0] === id);
  return s ? calculerManque({ id, nom: s[1], dep: s[2], alt: s[3] }, await pluieStation(id), periode, annee) : null;
}
