import type { PointInfo } from '@/components/carte-meteo/CarteInfo';
import type { ReponseComplements } from '@/app/api/carte-meteo/complements/route';
import type { ReponseBilans, ThemeBilan } from './cartes-info';
import { CHEF_LIEU_PAR_DEPARTEMENT } from './chefs-lieux';

/** Les stations de Corse sont rattachées au « 20 » : on les répartit entre la Corse-du-Sud et la Haute-Corse. */
export const depStation = (dep: string, lat: number) => (dep === '20' ? (lat < 42.2 ? '2A' : '2B') : dep.padStart(2, '0'));

/** Numéros des communes de Corse-du-Sud (code INSEE sans « 2A ») ; les deux départements n'en partagent aucun. */
const COMMUNES_2A = new Set(
  '001 004 006 008 011 014 017 018 019 021 022 024 026 027 028 031 032 035 038 040 041 048 056 060 061 062 064 065 066 070 071 085 089 090 091 092 094 098 099 100 103 104 108 114 115 117 118 119 127 128 129 130 131 132 133 139 141 142 144 146 154 158 160 163 174 181 186 189 191 196 197 198 200 203 204 209 211 212 215 228 232 240 247 249 253 254 258 259 262 266 268 269 270 271 272 276 278 279 282 284 285 288 295 300 308 310 312 322 323 324 326 330 331 336 345 348 349 351 357 358 359 360 362 363'.split(' '),
);
/**
 * Département d'un poste Météo-France d'après son numéro : les deux premiers chiffres, et en Corse la commune qui suit
 * (la station « SOLENZARA » est à Ventiseri, en Haute-Corse, plus au sud qu'Ajaccio).
 */
export const depPoste = (poste: string) => (poste.startsWith('20') ? (COMMUNES_2A.has(poste.slice(2, 5)) ? '2A' : '2B') : poste.slice(0, 2));

/**
 * Contrôle de cohérence des températures observées : une station qui s'écarte de plus de 8° de la médiane de ses voisines
 * (8 plus proches à moins de 80 km et à ±300 m d'altitude, pour ne pas comparer une vallée à des sommets) est écartée
 * (capteur défaillant, ex. 33,7° isolé un jour à 18°). Les cumuls de pluie et
 * les rafales ne sont pas filtrés : un orage localisé y donne légitimement une valeur isolée.
 */
export function sansValeursAberrantes(points: PointInfo[]): PointInfo[] {
  const rad = Math.PI / 180;
  const xy = points.map((p) => ({ x: p.lon * Math.cos(p.lat * rad) * 111, y: p.lat * 111 }));
  return points.filter((p, i) => {
    const voisins: { d: number; v: number }[] = [];
    for (let j = 0; j < points.length; j++) {
      if (j === i) continue;
      const altI = p.alt;
      const altJ = points[j].alt;
      if (altI != null && altJ != null && Math.abs(altI - altJ) > 300) continue;
      const d = (xy[i].x - xy[j].x) ** 2 + (xy[i].y - xy[j].y) ** 2;
      if (d < 80 * 80) voisins.push({ d, v: points[j].valeur });
    }
    if (voisins.length < 3) return true;
    const proches = voisins.sort((a, b) => a.d - b.d).slice(0, 8).map((x) => x.v).sort((a, b) => a - b);
    const mediane = proches[Math.floor(proches.length / 2)];
    return Math.abs(p.valeur - mediane) <= 8;
  });
}

/** Points d'une carte de bilan (réponse de /api/carte-meteo/bilans/) : stations de la carte `id`, sous une altitude maximale. */
export function pointsDuBilan(bilans: ReponseBilans, id: string, plafond = Infinity): PointInfo[] {
  return (bilans.cartes[id]?.valeurs ?? [])
    .map(([i, valeur]) => {
      const [code, nom, dep, lat, lon, alt] = bilans.stations[i];
      return { code, nom, dep: depStation(dep, lat), lat, lon, alt, valeur };
    })
    .filter((p) => p.alt == null || p.alt <= plafond);
}

/** Mesures dont les valeurs manquantes peuvent être complétées par Météo-Ciel : rafales et pluie sur 24 h, température du moment et maximale sur 24 h. */
export const THEMES_COMPLETES = ['obs-raf24', 'obs-rr24', 'obs-t', 'obs-tx24'];

/**
 * Points d'une mesure en direct, complétés par les valeurs importées de Météo-Ciel (/api/carte-meteo/complements/) quand elles
 * sont chargées : stations sans valeur dans les relevés Météo-France (rafales et pluie sur 24 h), stations sans relevé (Perpignan -
 * El Vernet, Cabestany, Cerbère…), et rafales sur 24 h mises à jour d'après le classement Météo-Ciel. Les températures sont
 * contrôlées par les stations voisines (pas la pluie ni les rafales). `plafond` : altitude maximale des stations (m).
 * Retourne aussi le nombre de valeurs ajoutées (gardées après contrôle) et de rafales mises à jour.
 */
export function pointsCompletes(
  bilans: ReponseBilans,
  theme: ThemeBilan,
  complements: ReponseComplements | null,
  plafond = Infinity
): { points: PointInfo[]; ajoutees: number; misesAJour: number } {
  let liste = pointsDuBilan(bilans, theme.id, plafond);
  const ajoutes: PointInfo[] = [];
  let misesAJour = 0;
  if (complements && THEMES_COMPLETES.includes(theme.id)) {
    const presents = new Set(liste.map((p) => p.code));
    const table = theme.id === 'obs-raf24' ? complements.rafales24 : theme.id === 'obs-rr24' ? complements.pluies24 : null;
    if (table) {
      for (const [code, nom, dep, lat, lon, alt] of bilans.stations) {
        if (presents.has(code)) continue;
        const valeur = table[`${normaliserNom(nom)}|${depStation(dep, lat)}`];
        if (valeur != null) ajoutes.push({ code, nom, dep: depStation(dep, lat), lat, lon, alt, valeur });
      }
      if (theme.id === 'obs-raf24') for (const s of complements.rafales24Ajouts ?? []) ajoutes.push({ code: `mc:${s.nom}`, nom: s.nom, dep: s.dep, lat: s.lat, lon: s.lon, alt: s.alt, valeur: s.valeur });
    } else if (theme.id === 'obs-tx24') {
      for (const s of complements.temperatures) if (s.tx24 != null) ajoutes.push({ code: `mc:${s.nom}`, nom: s.nom, dep: s.dep, lat: s.lat, lon: s.lon, alt: s.alt, valeur: s.tx24 });
    } else {
      for (const s of complements.temperatures) ajoutes.push({ code: `mc:${s.nom}`, nom: s.nom, dep: s.dep, lat: s.lat, lon: s.lon, alt: s.alt, valeur: s.valeur });
    }
    // Rafales : le classement Météo-Ciel (rafales sur 24 h) remplace la valeur du relevé quand il en a une pour la même station.
    if (theme.id === 'obs-raf24') {
      liste = liste.map((p) => {
        const v = complements.rafales24[`${normaliserNom(p.nom)}|${p.dep}`];
        if (v == null || v === p.valeur) return p;
        misesAJour++;
        return { ...p, valeur: v };
      });
    }
  }
  const toutes = [...liste, ...ajoutes.filter((p) => p.alt == null || p.alt <= plafond)];
  const points = theme.obs?.controle ? sansValeursAberrantes(toutes) : toutes;
  return { points, ajoutees: ajoutes.filter((a) => points.includes(a)).length, misesAJour };
}

/**
 * Stations d'altitude inconnue ou d'au plus `plafond` m (0 ou absent : toutes). Une zone sans aucune station sous le plafond
 * (département de montagne) garde toutes les siennes : on ne vide pas un classement.
 */
export function sousPlafondAltitude<T extends { alt?: number | null }>(points: T[], plafond?: number): T[] {
  if (!plafond) return points;
  const bas = points.filter((p) => p.alt == null || p.alt <= plafond);
  return bas.length ? bas : points;
}

/** Grandes villes qui ne sont pas chefs-lieux de leur département, avec leur département (les chefs-lieux : chefs-lieux.ts). */
const AUTRES_GRANDES_VILLES: [string, string][] = [
  ['Toulon', '83'], ['Le Havre', '76'], ['Saint-Étienne', '42'], ['Brest', '29'], ['Reims', '51'], ['Le Mans', '72'], ['Aix-en-Provence', '13'],
  ['Villeurbanne', '69'], ['Cannes', '06'], ['Antibes', '06'], ['Bayonne', '64'], ['Biarritz', '64'], ['Béziers', '34'], ['Narbonne', '11'],
  ['Sète', '34'], ['Montélimar', '26'], ['Dunkerque', '59'], ['Calais', '62'], ['Boulogne-sur-Mer', '62'], ['Cherbourg', '50'], ['Lorient', '56'],
  ['Saint-Malo', '35'], ['Saint-Nazaire', '44'], ['Royan', '17'], ['Cognac', '16'], ['Bergerac', '24'], ['Brive', '19'], ['Vichy', '03'],
  ['Roanne', '42'], ['Mulhouse', '68'], ['Colmar', '68'], ['Thionville', '57'], ['Abbeville', '80'], ['Saint-Quentin', '02'], ['Dieppe', '76'],
  ['Lannion', '22'], ['Morlaix', '29'], ['Mâcon', '71'], ['Annemasse', '74'], ['Saint-Raphaël', '83'], ['Fréjus', '83'], ['Hyères', '83'],
  ['Istres', '13'], ['Salon-de-Provence', '13'], ['Orange', '84'], ['Arles', '13'], ['Alès', '30'], ['Millau', '12'], ['Dax', '40'],
  ['Calvi', '2B'], ['Porto-Vecchio', '2A'], ['Figari', '2A'], ['Perpignan', '66'], ['Toulouse', '31'], ['Lyon', '69'], ['Marseille', '13'], ['Paris', '75'],
];

export const normaliserNom = (nom: string) =>
  nom
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[-'’]/g, ' ')
    .replace(/\bSAINTE?\b/g, (m) => (m === 'SAINTE' ? 'STE' : 'ST'))
    .replace(/\s+/g, ' ')
    .trim();

/** Villes retenues, par département (nom normalisé). */
const VILLES_PAR_DEPARTEMENT = new Map<string, string[]>();
for (const [dep, ville] of [...Object.entries(CHEF_LIEU_PAR_DEPARTEMENT), ...AUTRES_GRANDES_VILLES.map(([v, d]) => [d, v] as const)]) {
  VILLES_PAR_DEPARTEMENT.set(dep, [...(VILLES_PAR_DEPARTEMENT.get(dep) ?? []), normaliserNom(ville)]);
}

/**
 * Station d'une grande ville de son département (chef-lieu ou grande ville) : son nom Météo-France commence par celui de la
 * ville, suivi d'une fin de mot (« PARIS-MONTSOURIS », « LYON-BRON », « PERPIGNAN » ; pas « NICEY », « LILLERS », ni
 * « ST ETIENNE DE TINEE », un village des Alpes-Maritimes). `dep` : département de la station (2A / 2B pour la Corse).
 */
export function estStationGrandeVille(nomStation: string, dep: string): boolean {
  const n = normaliserNom(nomStation);
  return (VILLES_PAR_DEPARTEMENT.get(dep) ?? []).some((v) => n === v || n.startsWith(`${v} `));
}
