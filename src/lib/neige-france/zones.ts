import { CHEF_LIEU_PAR_DEPARTEMENT } from '@/lib/carte-meteo/chefs-lieux';
import { DEPARTEMENTS_FR } from '@/lib/carte-meteo/departements-fr';
import '@/lib/carte-meteo/grandes-zones'; // déclare les moitiés et quarts de la France comme zones nommées
import { GRANDES_VILLES } from '@/lib/carte-meteo/grandes-villes';
import { ANCIENNES_REGIONS, DANS_LE_MASSIF, departementsDeLaRegion, NOM_ZONE_MEDITERRANEE, REGIONS_FR } from '@/lib/carte-meteo/regions-fr';
import { neigeLe, type DonneesNeige } from './donnees';

/** Zone de la carte de neige, d'après la valeur de SelecteurZone (« france », « reg:<nom> », « dep:<code> »). */
export interface ZoneNeige {
  id: string;
  nom: string;
  /** « dans les Pyrénées-Orientales », « en Occitanie », « sur le pourtour méditerranéen ». */
  lieu: string;
  /** « du département », « de la région », « de la zone ». */
  de: string;
  /** Départements de la zone. */
  codes: string[];
}

export const VALEUR_MEDITERRANEE = `reg:${NOM_ZONE_MEDITERRANEE}`;

const LISTES: [string, string][] = [
  ['dans l’', '01 02 03 10 11 27 34 36 60 61 89'],
  ['dans les ', '04 05 06 08 13 22 40 64 65 66 78 79 88 92'],
  ['dans le ', '14 15 18 25 29 30 32 39 41 45 46 47 49 56 59 62 63 67 68 69 81 82 83 84 90 94 95'],
  ['dans la ', '23 26 42 50 51 55 58 72 80 86'],
  ['à ', '75'],
];
const ARTICLE_DEP: Record<string, string> = Object.fromEntries(LISTES.flatMap(([a, codes]) => codes.split(' ').map((c) => [c, a])));
const ARTICLE_REGION: Record<string, string> = {
  'Grand Est': 'dans le ',
  'Hauts-de-France': 'dans les ',
  'Pays de la Loire': 'dans les ',
  'Languedoc-Roussillon': 'dans le ',
  Limousin: 'dans le ',
  'Nord-Pas-de-Calais': 'dans le ',
};

/** null : la France entière. */
export function zoneNeige(valeur: string): ZoneNeige | null {
  if (valeur.startsWith('dep:')) {
    const code = valeur.slice(4);
    const nom = (DEPARTEMENTS_FR[code] ?? code).replace(/'/g, '’');
    return { id: code, nom, lieu: `${ARTICLE_DEP[code] ?? 'en '}${nom}`, de: 'du département', codes: [code] };
  }
  if (valeur.startsWith('reg:')) {
    const cle = valeur.slice(4);
    const codes = departementsDeLaRegion(cle);
    const nom = cle.replace(/ \(.*\)$/, '');
    const id = nom.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    if (cle === NOM_ZONE_MEDITERRANEE) return { id, nom, lieu: 'sur le pourtour méditerranéen', de: 'de la zone', codes };
    if (DANS_LE_MASSIF[cle]) return { id, nom, lieu: DANS_LE_MASSIF[cle], de: 'de la zone', codes };
    const region = REGIONS_FR.includes(cle) || ANCIENNES_REGIONS.includes(cle);
    return { id, nom, lieu: `${region ? (ARTICLE_REGION[cle] ?? 'en ') : 'dans le '}${nom}`, de: region ? 'de la région' : 'de la zone', codes };
  }
  return null;
}

/** Surface (km²) enneigée de la zone, jour par jour : mailles d'au moins 1 cm de neige, comptées pour leur part située dans la zone. */
export function surfaceZone(d: DonneesNeige, parts: Float32Array): Float32Array {
  const mailles: number[] = [];
  parts.forEach((p, i) => p > 0 && mailles.push(i));
  const res = new Float32Array(d.nbJours);
  for (let j = 0; j < d.nbJours; j++) {
    if (Number.isNaN(d.surface[j])) {
      res[j] = NaN;
      continue;
    }
    let s = 0;
    for (const i of mailles) if (neigeLe(d, j, i)) s += parts[i];
    res[j] = s * 64;
  }
  return res;
}

export interface Ville {
  nom: string;
  lat: number;
  lon: number;
}

/** Villes repères de la zone, de la plus utile à la moins utile : les grandes villes d'un département, sinon les préfectures d'abord. */
export async function villesDeLaZone(codes: string[]): Promise<Ville[]> {
  const r = await fetch('/geo/communes.json');
  if (!r.ok) return [];
  const communes = (await r.json()) as Record<string, [string, number, number, number][]>;
  const noms: [string, string][] = [];
  const parDep = codes.length === 1 ? 9 : codes.length <= 3 ? 5 : codes.length <= 9 ? 2 : 1;
  for (const c of codes) if (CHEF_LIEU_PAR_DEPARTEMENT[c]) noms.push([c, CHEF_LIEU_PAR_DEPARTEMENT[c]]);
  for (let k = 0; k < parDep; k++) for (const c of codes) if (GRANDES_VILLES[c]?.[k]) noms.push([c, GRANDES_VILLES[c][k]]);
  const vues = new Set<string>();
  return noms.flatMap(([c, nom]) => {
    const v = communes[c]?.find((x) => x[0] === nom);
    if (!v || vues.has(c + nom)) return [];
    vues.add(c + nom);
    return [{ nom, lat: v[1], lon: v[2] }];
  });
}
