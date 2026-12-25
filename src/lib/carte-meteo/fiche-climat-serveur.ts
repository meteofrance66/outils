import 'server-only';
import { gunzipSync } from 'node:zlib';
import { depStation } from './stations-bilan';
import { lireFiche, nomStation, type FicheClimat, type StationClimat } from './fiche-climat';

/** Fiches climatologiques de Météo-France, publiées par notre dépôt climato : le catalogue est relu chaque jour, une fiche aussi. */
const URL_CLIMATO = (process.env.CLIMATO_DATA_URL || 'https://data.alertes-meteo.com/climato/data').replace(/\/$/, '');
const JOUR = 24 * 3600_000;
const MAX_FICHES = 300;
type Garde<T> = { a: number; p: Promise<T> };
let catalogue: Garde<StationClimat[]> | null = null;
/** Années de mesures de chaque station du catalogue. */
let annees = new Map<string, number[]>();
const fiches = new Map<string, Garde<FicheClimat | null>>();

export async function telecharger(chemin: string): Promise<Buffer> {
  const r = await fetch(`${URL_CLIMATO}/${chemin}`, { cache: 'no-store', signal: AbortSignal.timeout(30_000) });
  if (!r.ok) throw new Error(`climato ${chemin} : ${r.status}`);
  return Buffer.from(await r.arrayBuffer());
}

export function stationsClimat(): Promise<StationClimat[]> {
  if (catalogue && Date.now() - catalogue.a < JOUR) return catalogue.p;
  const avant = catalogue;
  const garde: Garde<StationClimat[]> = {
    a: Date.now(),
    p: telecharger('stations.json.gz').then((b) => {
      const j = JSON.parse(gunzipSync(b).toString('utf8')) as { stations: { num_poste: string; nom: string; departement: string; lat: number; alti: number | null; first_date?: string; years?: number[]; has_normales?: boolean; active?: boolean }[] };
      annees = new Map(j.stations.filter((s) => s.has_normales).map((s) => [s.num_poste, s.years ?? []]));
      return j.stations
        .filter((s) => s.has_normales)
        .map((s): StationClimat => [s.num_poste, nomStation(s.nom), depStation(s.departement, s.lat), Math.round(s.alti ?? 0), Number(s.first_date?.slice(0, 4) ?? 0), s.active ? 1 : 0])
        .sort((a, b) => a[1].localeCompare(b[1], 'fr'));
    }),
  };
  catalogue = garde;
  // En panne : le catalogue d'avant sert encore, et l'essai suivant recommence.
  return garde.p.catch((e) => {
    if (catalogue === garde) catalogue = avant && { a: Date.now() - JOUR + 60_000, p: avant.p };
    if (avant) return avant.p;
    throw e;
  });
}

export const anneesStation = async (id: string): Promise<number[]> => (await stationsClimat(), annees.get(id) ?? []);

/** Fiche d'une station ; nulle si elle n'existe pas ou n'est pas complète. */
export async function ficheClimat(id: string): Promise<FicheClimat | null> {
  const s = (await stationsClimat()).find((x) => x[0] === id);
  if (!s) return null;
  let g = fiches.get(id);
  if (!g || Date.now() - g.a > JOUR) {
    g = { a: Date.now(), p: telecharger(`stations/${id}/normales.json`).then((b) => lireFiche(JSON.parse(b.toString('utf8')), s)) };
    g.p.catch(() => fiches.delete(id));
    if (fiches.size >= MAX_FICHES) fiches.delete(fiches.keys().next().value!);
    fiches.set(id, g);
  }
  return g.p;
}
