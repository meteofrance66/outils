import 'server-only';
import type { ObsSnapshot, SixObs, StationRecords } from '@/lib/obs/types';
import { PREMIER_MOIS } from './bilans-temperature';
import { moisEntier, normalePeriode, type EcartNormale, type MesureEcart } from './ecart-normale';
import { DEBUT_ARCHIVE, extremesQuotidiens } from './extremes-mois';
import { instantParis, jourParis } from './obs-pictos';
import { temperaturesObservees, type ReleveTemperature, type ReponseTemperature } from './obs-temperature';
import { depStation } from './stations-bilan';

const COUVERTURE_MIN = 0.8;
const arrondi = (v: number) => Math.round(v * 10) / 10;

/** Maxi (6 h à 6 h UTC) et mini de la dernière journée complète, de la même date. */
export function extremesDeLaVeille(snap: ObsSnapshot, six: Record<string, SixObs[]>) {
  const mini = temperaturesObservees(snap, six, 'mini', -1);
  const maxi = temperaturesObservees(snap, six, 'maxi', -1, '6-6');
  // Avant 7 h, la journée de 6 h à 6 h close est celle d'avant : on prend la maximale de la journée civile.
  return { mini, maxi: maxi && mini && maxi.jour !== mini.jour ? temperaturesObservees(snap, six, 'maxi', -1) : maxi };
}

/** Écart de chaque station à sa normale 1991-2020 : la veille (« hier »), ou un mois (AAAA-MM ; en cours : jusqu'à la veille). */
export async function ecartsNormales(snap: ObsSnapshot, six: Record<string, SixObs[]>, records: Record<string, StationRecords>, mesure: MesureEcart, periode: string): Promise<ReponseTemperature | null> {
  const aujourdhui = jourParis(Date.now());
  const champs = mesure === 'moy' ? (['tx', 'tn'] as const) : mesure === 'maxi' ? (['tx'] as const) : (['tn'] as const);
  let dates: string[];
  /** Pour chaque champ, la moyenne de chaque station sur la période. */
  const valeurs = new Map<'tx' | 'tn', Map<string, number>>();
  let ecartees: ReponseTemperature['ecartees'] = [];
  const parMois = /^\d{4}-\d{2}$/.test(periode) && periode >= PREMIER_MOIS && periode <= aujourdhui.slice(0, 7);
  if (parMois) {
    const [a, m] = periode.split('-').map(Number);
    const nb = new Date(Date.UTC(a, m, 0)).getUTCDate();
    dates = Array.from({ length: nb }, (_, i) => `${periode}-${String(i + 1).padStart(2, '0')}`).filter((d) => d >= DEBUT_ARCHIVE && d < aujourdhui);
    // Le 1er du mois, aucune journée n'est terminée.
    if (!dates.length) return null;
    const stations = snap.stations.filter((s) => s.lat != null && s.lon != null && s.kind !== 'amateur').map((s) => ({ id: s.id, lat: s.lat!, lon: s.lon!, alt: s.alt ?? null, dep: s.id.slice(0, 2) }));
    const lus = await Promise.all(champs.map((c) => extremesQuotidiens(dates, Date.now(), stations, c)));
    for (const [k, champ] of champs.entries()) {
      const jours = lus[k].filter((j) => j.valeurs);
      if (jours.length < dates.length * COUVERTURE_MIN) return null;
      const sommes = new Map<string, [number, number]>();
      for (const j of jours) for (const [id, v] of j.valeurs!) {
        const s = sommes.get(id) ?? [0, 0];
        sommes.set(id, [s[0] + v, s[1] + 1]);
      }
      valeurs.set(champ, new Map([...sommes].filter(([, s]) => s[1] >= jours.length * COUVERTURE_MIN).map(([id, s]) => [id, s[0] / s[1]])));
    }
  } else {
    const { maxi, mini } = extremesDeLaVeille(snap, six);
    if (!maxi || !mini) return null;
    dates = [maxi.jour];
    for (const c of champs) {
      const r = c === 'tx' ? maxi : mini;
      valeurs.set(c, new Map(r.stations.map((s) => [s.id, s.v])));
      ecartees = [...ecartees, ...r.ecartees];
    }
  }
  const stations = snap.stations.flatMap((s): ReleveTemperature[] => {
    if (s.lat == null || s.lon == null || s.kind === 'amateur') return [];
    let somme = 0;
    const mesures: NonNullable<ReleveTemperature['mesures']> = {};
    for (const c of champs) {
      const v = valeurs.get(c)!.get(s.id);
      const n = normalePeriode(records[s.id]?.normals, dates, c);
      if (v == null || n == null) return [];
      somme += v - n;
      mesures[c] = arrondi(v);
    }
    return [{ id: s.id, nom: s.name, dep: depStation(s.dept, s.lat), lat: s.lat, lon: s.lon, alt: s.alt ?? null, secondaire: s.kind === 'secondaire', h: null, exacte: false, v: arrondi(somme / champs.length), mesures }];
  });
  if (stations.length < 200) return null;
  const [du, au] = [dates[0], dates[dates.length - 1]];
  const ecart: EcartNormale = { mesure, type: parMois ? 'mois' : 'jour', du, au, entier: parMois && moisEntier(dates) };
  const fin = new Date(instantParis(new Date(Date.parse(`${au}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10), 0)).toISOString();
  return { majA: snap.updatedAt, mode: mesure === 'mini' ? 'mini' : 'maxi', jour: au, debut: new Date(instantParis(du, 0)).toISOString(), jusqua: fin, complete: true, ecart, stations, ecartees };
}
