import { typographieFr } from './affiche-textes';
import type { CarteAnnees, PointAnnee } from './carte-annees-dessin';
import type { CasesClimat } from './fiche-climat';
import { nomPropre } from './noms-stations';
import type { ReponseTemperature } from './obs-temperature';
import { VILLES_REPERES } from './villes-coords';

/**
 * Deux affiches d'après les relevés d'hier des stations de Météo-France (maxi et mini de la journée, de 0h00 à 24h00, heure de Paris) :
 *   amplitude  écart entre la maxi et la mini de chaque station (amplitude thermique de la journée) ;
 *   contraste  la maxi de chaque station, et l'écart entre l'endroit le plus chaud et le plus froid de la zone.
 * Les stations au-dessus de 1 000 m sont écartées du contraste (comparer des villes, pas des sommets), comme sur les cartes des températures.
 */
export type SorteEcart = 'amplitude' | 'contraste';
export interface StationEcart { id: string; nom: string; dep: string; lat: number; lon: number; alt: number; tx: number; tn: number }
export interface BilanEcart {
  sorte: SorteEcart;
  jour: string;
  complet: boolean;
  stations: StationEcart[];
  villes: StationEcart[];
  /** Amplitude : la plus forte et la plus faible ; contraste : la maxi la plus haute et la plus basse. */
  haut: StationEcart;
  bas: StationEcart;
  moyenne: number;
}
export const ALT_MAX_CONTRASTE = 1000;
const valeur = (s: StationEcart, sorte: SorteEcart) => (sorte === 'amplitude' ? s.tx - s.tn : s.tx);

/** Stations qui ont une maxi et une mini hier, dans la zone. */
export function stationsEcart(maxi: ReponseTemperature, mini: ReponseTemperature, dans: (dep: string) => boolean): StationEcart[] {
  const tn = new Map(mini.stations.map((s) => [s.id, s.v]));
  return maxi.stations.flatMap((s) => {
    const n = tn.get(s.id);
    if (n == null || !dans(s.dep) || n > s.v) return [];
    return [{ id: s.id, nom: nomPropre(s.nom), dep: s.dep, lat: s.lat, lon: s.lon, alt: s.alt ?? 0, tx: s.v, tn: n }];
  });
}

/** Grandes villes d'abord (station la plus proche, à moins de 20 km, sous 700 m), puis les autres stations. */
function villesEcart(stations: StationEcart[], sorte: SorteEcart): StationEcart[] {
  const d = (s: StationEcart, lat: number, lon: number) => Math.hypot((s.lat - lat) * 111, (s.lon - lon) * 77);
  const prises = new Set<StationEcart>();
  const villes = VILLES_REPERES.flatMap(([nom, lat, lon, dep]) => {
    const s = stations.filter((x) => x.dep === dep && !prises.has(x) && x.alt < 700).reduce<StationEcart | null>((m, x) => (!m || d(x, lat, lon) < d(m, lat, lon) ? x : m), null);
    if (!s || d(s, lat, lon) > 20) return [];
    prises.add(s);
    return [{ ...s, nom }];
  });
  const autres = stations.filter((s) => !prises.has(s)).sort((a, b) => valeur(b, sorte) - valeur(a, sorte));
  return [...villes, ...autres];
}

export function bilanEcart(maxi: ReponseTemperature, mini: ReponseTemperature, sorte: SorteEcart, dans: (dep: string) => boolean): BilanEcart | null {
  const toutes = stationsEcart(maxi, mini, dans);
  const stations = sorte === 'contraste' ? toutes.filter((s) => s.alt <= ALT_MAX_CONTRASTE) : toutes;
  if (stations.length < 2) return null;
  const tri = [...stations].sort((a, b) => valeur(b, sorte) - valeur(a, sorte));
  return {
    sorte, jour: maxi.jour, complet: maxi.complete && mini.complete, stations,
    villes: villesEcart(stations, sorte),
    haut: tri[0], bas: tri.at(-1)!,
    moyenne: stations.reduce((s, x) => s + valeur(x, sorte), 0) / stations.length,
  };
}

const virgule = (v: number) => (Math.round(v * 10) / 10).toFixed(1).replace('.', ',').replace('-', '−');
export const degres = (v: number) => `${virgule(v)}°C`;
const ecart = (v: number) => `${virgule(v)}°C`;
export const jourEcart = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).replace(/ 1 /, ' 1er ');

const CLASSES_AMPLITUDE = [
  { nom: 'moins de 5°C', couleur: '#9ec9e8', min: -Infinity },
  { nom: '5 à 10°C', couleur: '#5aa469', min: 5 },
  { nom: '10 à 15°C', couleur: '#e3b505', min: 10 },
  { nom: '15 à 20°C', couleur: '#e8751a', min: 15 },
  { nom: '20°C et plus', couleur: '#c0262d', min: 20 },
];
const COULEURS_MAXI = ['#3b4cc0', '#8fb3ef', '#f2d17a', '#f4a05a', '#e5603a', '#a5162b'];
/** Six classes de 5°C, calées sur les maxi du jour (de la plus basse, arrondie à 5°C en dessous, vers le haut). */
function classesMaxi(stations: StationEcart[]) {
  const min = Math.min(...stations.map((s) => s.tx));
  const max = Math.max(...stations.map((s) => s.tx));
  const debut = Math.max(Math.floor(min / 5) * 5, Math.ceil(max / 5) * 5 - 30);
  return COULEURS_MAXI.map((couleur, k) => {
    const bas = debut + 5 * k;
    const nom = k === 0 ? `moins de ${bas + 5}°C` : k === 5 ? `${bas}°C et plus` : `${bas} à ${bas + 5}°C`;
    return { nom: nom.replace(/-/g, '−'), couleur, min: k === 0 ? -Infinity : bas };
  });
}
type Classe = { nom: string; couleur: string; min: number };
const couleur = (c: Classe[], v: number) => c.reduce((x, k) => (v >= k.min ? k.couleur : x), c[0].couleur);

function point(s: StationEcart, sorte: SorteEcart, c: Classe[]): PointAnnee {
  const v = valeur(s, sorte);
  return { nom: s.nom, lat: s.lat, lon: s.lon, alt: s.alt, couleur: couleur(c, v), grand: sorte === 'amplitude' ? ecart(v) : degres(v), petit: sorte === 'amplitude' ? `${degres(s.tn)} → ${degres(s.tx)}` : `mini ${degres(s.tn)}` };
}

export function casesEcart(b: BilanEcart): CasesClimat {
  if (b.sorte === 'amplitude')
    return {
      annee: [
        { nom: 'Plus forte amplitude', valeur: ecart(b.haut.tx - b.haut.tn), detail: `${b.haut.nom} (${degres(b.haut.tn)} → ${degres(b.haut.tx)})`, ton: 'chaleur' },
        { nom: 'Plus faible', valeur: ecart(b.bas.tx - b.bas.tn), detail: b.bas.nom, ton: 'gel' },
        { nom: 'En moyenne', valeur: ecart(b.moyenne), detail: `sur ${b.stations.length} stations`, ton: 'temperature' },
        { nom: '15°C ou plus', valeur: String(b.stations.filter((s) => s.tx - s.tn >= 15).length), detail: 'stations', ton: 'soleil' },
      ],
      jours: [],
      records: [],
    };
  return {
    annee: [
      { nom: 'Écart', valeur: ecart(b.haut.tx - b.bas.tx), detail: 'entre les maxi', ton: 'chaleur' },
      { nom: 'Le plus chaud', valeur: degres(b.haut.tx), detail: b.haut.nom, ton: 'soleil' },
      { nom: 'Le plus froid', valeur: degres(b.bas.tx), detail: b.bas.nom, ton: 'gel' },
      { nom: 'Maxi moyenne', valeur: degres(b.moyenne), detail: `sur ${b.stations.length} stations`, ton: 'temperature' },
    ],
    jours: [],
    records: [],
  };
}

export function carteEcart(b: BilanEcart): Omit<CarteAnnees, 'nbVilles' | 'fond'> {
  const c = b.sorte === 'amplitude' ? CLASSES_AMPLITUDE : classesMaxi(b.stations);
  return {
    points: b.stations.map((s) => point(s, b.sorte, c)),
    villes: b.villes.map((s) => point(s, b.sorte, c)),
    cases: casesEcart(b),
    legende: c.map(({ nom, couleur: x }) => ({ nom, couleur: x })),
    pastille: jourEcart(b.jour).toUpperCase(),
  };
}

export function titreEcart(b: BilanEcart): string {
  if (b.sorte === 'amplitude') return typographieFr(`${ecart(b.haut.tx - b.haut.tn)} entre le matin\net l’après-midi à ${b.haut.nom}`);
  return typographieFr(`${ecart(b.haut.tx - b.bas.tx)} d’écart entre\n${b.haut.nom} et ${b.bas.nom}`);
}
export const sousEcart = (b: BilanEcart) =>
  typographieFr(b.sorte === 'amplitude' ? `Amplitude thermique ${jourEcart(b.jour)} : écart entre la maxi et la mini de chaque station` : `Températures maximales ${jourEcart(b.jour)} : le plus chaud et le plus froid (stations sous ${ALT_MAX_CONTRASTE.toLocaleString('fr-FR')} m)`);
export const sourceEcart = (b: BilanEcart) =>
  typographieFr(`Source : Météo-France, relevés des stations, ${jourEcart(b.jour)} de 0h00 à 24h00 (heure de Paris)${b.complet ? '' : ', journée pas encore complète'}.`);

export function texteEcart(b: BilanEcart, lieu: string): string {
  const villes = b.villes.slice(0, 8);
  return typographieFr([
    titreEcart(b).replace('\n', ' '),
    '',
    b.sorte === 'amplitude'
      ? `${jourEcart(b.jour).charAt(0).toUpperCase()}${jourEcart(b.jour).slice(1)}, ${lieu}, la plus forte amplitude thermique a été relevée à ${b.haut.nom} : ${degres(b.haut.tn)} au plus bas, ${degres(b.haut.tx)} au plus haut. La plus faible : ${ecart(b.bas.tx - b.bas.tn)} à ${b.bas.nom}. En moyenne, ${ecart(b.moyenne)} d’écart entre la mini et la maxi.`
      : `${jourEcart(b.jour).charAt(0).toUpperCase()}${jourEcart(b.jour).slice(1)}, ${lieu}, ${ecart(b.haut.tx - b.bas.tx)} séparaient la maxi la plus haute, ${degres(b.haut.tx)} à ${b.haut.nom}, de la plus basse, ${degres(b.bas.tx)} à ${b.bas.nom} (stations sous ${ALT_MAX_CONTRASTE.toLocaleString('fr-FR')} m).`,
    '',
    villes.map((s) => (b.sorte === 'amplitude' ? `${s.nom} : ${ecart(s.tx - s.tn)} (${degres(s.tn)} → ${degres(s.tx)})` : `${s.nom} : ${degres(s.tx)}`)).join('\n'),
    '',
    sourceEcart(b),
  ].join('\n'));
}
