import 'server-only';
import { depotSim } from './depot-sim';
import { bornesFroid, NB_HIVERS, PREMIER_HIVER, saisonDe, type StationFroid } from './froid';
import type { ReponseTemperature } from './obs-temperature';
import { ajouterJours, joursEntre } from './pluie-totale';

/**
 * Heures à moins de 7,2°C de chaque station et de chaque jour, du 1er octobre au 31 mars, depuis l'hiver 2010-2011 : comptées chaque nuit sur le VPS
 * (scripts/vagues-sim2/froid.py) dans les fichiers horaires de Météo-France.
 */
export const JOURS_HIVER = 183;
const ABSENT = 255;
/** Part des jours mesurés demandée : au-dessous, la station (ou l'hiver) n'est pas comptée. */
const COMPLET = 0.95;
interface Index {
  maj: string;
  premiere: number;
  saisons: number;
  fin: string;
  stations: [string, string, number, number, number, string][];
}
const cartes = new Map<string, ReponseTemperature>();
let octets: Promise<Uint8Array> | null = null;
const depot = depotSim(process.env.FROID_URL || 'https://data.alertes-meteo.com/froid-horaire', 'Heures de froid', () => {
  cartes.clear();
  octets = null;
});

/** Rang d'un jour dans l'hiver, le 29 février gardant toujours sa place. */
export const rangHiver = (iso: string) => joursEntre('2019-10-01', `${iso.slice(5) < '10-01' ? 2020 : 2019}${iso.slice(4)}`);
/** Heures de froid d'une station entre deux rangs d'un hiver, ramenées à la période entière ; −1 s'il manque trop de jours. Le 29 février n'existe pas toujours. */
export function sommeHiver(h: Uint8Array, debut: number, i0: number, i1: number, annee: number): number {
  const bissextile = new Date(Date.UTC(annee, 1, 29)).getUTCMonth() === 1;
  let [n, lus, somme] = [0, 0, 0];
  for (let i = i0; i <= i1; i++) {
    if (i === 151 && !bissextile) continue;
    n++;
    const x = h[debut + i];
    if (x === ABSENT) continue;
    lus++;
    somme += x;
  }
  return !lus || lus < n * COMPLET ? -1 : Math.round((somme * n) / lus);
}

/** Réponse de l'affiche « Heures de froid des vergers ». */
export async function heuresDeFroid(demande: string): Promise<ReponseTemperature> {
  const ix = (await depot.index()) as unknown as Index;
  const { du, au } = bornesFroid(demande, ix.fin);
  const cle = `${du}_${au}`;
  let r = cartes.get(cle);
  if (!r) {
    const h = await (octets ??= depot.binaire('heures.bin.gz').then((b) => new Uint8Array(b)).catch((e) => {
      octets = null;
      throw e;
    }));
    const pas = ix.saisons * JOURS_HIVER;
    if (h.length !== ix.stations.length * pas) throw new Error('Heures de froid : fichiers incohérents');
    const saison = saisonDe(du);
    const [i0, i1] = [rangHiver(du), rangHiver(au)];
    const somme = (k: number, s: number) => (s < ix.premiere ? -1 : sommeHiver(h, k * pas + (s - ix.premiere) * JOURS_HIVER, i0, i1, s + 1));
    const stations = ix.stations.flatMap(([id, nom, lat, lon, alt, dep], k): StationFroid[] => {
      const v = somme(k, saison);
      return v < 0 ? [] : [{ id, nom, dep, lat, lon, alt, v, h: null, exacte: false, hivers: Array.from({ length: NB_HIVERS }, (_, j) => somme(k, saison - NB_HIVERS + j)) }];
    });
    r = {
      majA: ix.maj, mode: 'direct', jour: au, debut: `${du}T00:00:00Z`, jusqua: `${ajouterJours(au, 1)}T00:00:00Z`, complete: true, ecartees: [], stations,
      froid: { du, au, min: `${PREMIER_HIVER}-10-01`, max: ix.fin, saison },
    };
    if (cartes.size >= 12) cartes.delete(cartes.keys().next().value!);
    cartes.set(cle, r);
  }
  return r;
}
