import 'server-only';
import { depotSim } from './depot-sim';
import { bornesDizaine, dizaineDemandee, placeNiveau, PREMIERE_NAPPES, type StationNappe } from './nappes';
import type { ReponseTemperature } from './obs-temperature';
import { ajouterJours } from './pluie-totale';

/**
 * Niveau moyen de chaque puits (piézomètre) et de chaque dizaine de jours depuis 1970, en cm au-dessus du niveau de la mer : préparé chaque nuit sur le VPS
 * (scripts/nappes/nappes.py) d'après la banque nationale ADES.
 */
const VIDE = -2147483648;
interface Index {
  maj: string;
  premiere: number;
  annees: number;
  /** Dernière dizaine connue de la plupart des puits : année, rang. */
  derniere: [number, number];
  /** Code, commune, département, latitude, longitude, altitude, profondeur (m), nappe, première année. */
  points: [string, string, string, number, number, number | null, number | null, string, number][];
}
const cartes = new Map<string, ReponseTemperature>();
let niveaux: Promise<Int32Array> | null = null;
const depot = depotSim(process.env.NAPPES_URL || 'https://data.alertes-meteo.com/nappes', 'Nappes', () => {
  cartes.clear();
  niveaux = null;
});

/** Entiers 32 bits rangés octet par octet (tous les octets faibles d'abord). */
export function degrouper(o: Uint8Array): Int32Array {
  const n = o.length / 4;
  const v = new Int32Array(n);
  for (let i = 0; i < n; i++) v[i] = o[i] | (o[n + i] << 8) | (o[2 * n + i] << 16) | (o[3 * n + i] << 24);
  return v;
}

/** Un puits à une dizaine : sa place parmi les autres années, et son évolution en trois dizaines (cm) ; nul sans mesure ou sans assez d'années. `l` : ses `annees` × 36 niveaux. */
export function etatPuits(l: Int32Array, r: number, k: number): { v: number; mois: number | null; annees: number } | null {
  const x = l[r * 36 + k];
  if (x === undefined || x === VIDE) return null;
  const autres: number[] = [];
  for (let a = 0; a * 36 < l.length; a++) if (a !== r && l[a * 36 + k] !== VIDE) autres.push(l[a * 36 + k]);
  const v = placeNiveau(x, autres);
  if (v == null) return null;
  const avant = l[r * 36 + k - 3];
  return { v, mois: avant === undefined || avant === VIDE ? null : x - avant, annees: autres.length + 1 };
}

/** Réponse de l'affiche « Niveau des nappes ». */
export async function niveauNappes(demande: string): Promise<ReponseTemperature> {
  const ix = (await depot.index()) as unknown as Index;
  const [annee, k] = dizaineDemandee(demande, ix.derniere);
  const cle = `${annee}-${k}`;
  let r = cartes.get(cle);
  if (!r) {
    const v = await (niveaux ??= depot.binaire('niveaux.bin.gz').then((b) => degrouper(new Uint8Array(b))).catch((e) => {
      niveaux = null;
      throw e;
    }));
    const pas = ix.annees * 36;
    if (v.length !== ix.points.length * pas) throw new Error('Nappes : fichiers incohérents');
    const stations = ix.points
      .flatMap(([id, nom, dep, lat, lon, alt, prof], i): StationNappe[] => {
        const e = etatPuits(v.subarray(i * pas, (i + 1) * pas), annee - ix.premiere, k);
        return e ? [{ id, nom, dep, lat, lon, alt, h: null, exacte: false, ...(prof ? { moment: `puits de ${prof} m` } : {}), ...e }] : [];
      })
      // À égalité (jamais aussi bas), les puits suivis depuis le plus longtemps d'abord.
      .sort((a, b) => b.annees! - a.annees!);
    const { du, au } = bornesDizaine(annee, k);
    r = {
      majA: ix.maj, mode: 'direct', jour: au, debut: `${du}T00:00:00Z`, jusqua: `${ajouterJours(au, 1)}T00:00:00Z`, complete: true, ecartees: [], stations,
      nappes: { du, au, min: `${PREMIERE_NAPPES}-01-01`, max: bornesDizaine(...ix.derniere).au, annee, k },
    };
    if (cartes.size >= 12) cartes.delete(cartes.keys().next().value!);
    cartes.set(cle, r);
  }
  return r;
}
