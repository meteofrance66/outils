import { typographieFr } from './affiche-textes';
import { ecart, nomHiver, phraseEvenement, type LigneHiver, type ZoneHiver } from './el-nino';
import type { CaseClimat, CasesClimat } from './fiche-climat';
import { DEPARTEMENTS_FR } from './departements-fr';
import { periodePluie } from './pluie-totale';

/**
 * Cartes de l'époque des grands El Niño : pluie et neige au sol d'après la réanalyse SIM2 de Météo-France (carrés de 8 km, chaque jour depuis 1958),
 * pour tout un hiver ou pour un épisode marquant (grosse pluie, vague de froid).
 */
export type TypeEpoque = 'pluie' | 'neige';
export interface CarteEpoque {
  type: TypeEpoque;
  du: string;
  au: string;
  /** Centre de chaque carré, dans l'ordre de la grille SIM2. */
  lat: number[];
  lon: number[];
  /** Département de chaque carré. */
  dep: string[];
  /** Pluie (mm) ou jours avec au moins 1 cm de neige au sol ; null si le carré manque. */
  v: (number | null)[];
  /** Pluie normale (1991-2020) des mêmes dates, en mm ; seulement pour la pluie. */
  normale: (number | null)[] | null;
}

/** Une carte proposée : tout l'hiver, ou un épisode marquant. `pct` : pluie en % de la normale (hiver entier). */
export interface ChoixEpoque {
  cle: string;
  annee: number;
  type: TypeEpoque;
  du: string;
  au: string;
  pct: boolean;
  /** Épisode : sa première ligne (« Grosse pluie du 17 au 19 décembre »), vide pour l'hiver entier. */
  episode: string;
  bouton: string;
}

const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
/** Date du jour k de l'hiver « y » (0 : 1er décembre de y−1). */
export const dateHiver = (y: number, k: number) => iso(Date.UTC(y - 1, 11, 1 + k));
const finHiver = (y: number) => iso(Date.UTC(y, 2, 0));

/** Cartes d'un hiver : pluie et neige de tout l'hiver, puis ses grosses pluies et ses vagues de froid. */
export function choixEpoque(l: LigneHiver, multi: boolean, finEnCours: number | null): ChoixEpoque[] {
  const y = l.annee;
  const au = l.enCours && finEnCours != null ? dateHiver(y, finEnCours) : finHiver(y);
  const du = dateHiver(y, 0);
  const c: ChoixEpoque[] = [
    { cle: `${y}-pluie`, annee: y, type: 'pluie', du, au, pct: true, episode: '', bouton: '🌧️ Pluie de l’hiver' },
    { cle: `${y}-neige`, annee: y, type: 'neige', du, au, pct: false, episode: '', bouton: '❄️ Neige de l’hiver' },
  ];
  for (const e of l.evenements) {
    if (e.type !== 'pluie' && e.type !== 'froid') continue;
    const [titre] = phraseEvenement(e, y, multi);
    const court = titre.replace(/\s*\(\d+\s*jours\)$/, '');
    c.push({
      cle: `${y}-${e.type}-${e.debut}`, annee: y, type: e.type === 'pluie' ? 'pluie' : 'neige', du: dateHiver(y, e.debut), au: dateHiver(y, e.fin), pct: false, episode: court,
      bouton: e.type === 'pluie' ? `🌧️ ${court}` : `❄️ Neige : ${court.charAt(0).toLowerCase()}${court.slice(1)}`,
    });
  }
  return c;
}

/** Cadre de chaque zone (degrés) : sud, nord, ouest, est. */
export const CADRES_EPOQUE: Record<ZoneHiver, [number, number, number, number] | null> = {
  po: [42.32, 42.98, 1.68, 3.22],
  occitanie: [42.3, 45.1, -0.35, 4.9],
  france: null,
};
/** Villes écrites sur la carte, avec la valeur du carré où elles se trouvent. */
export const VILLES_EPOQUE: Record<ZoneHiver, [string, number, number][]> = {
  po: [['Perpignan', 42.7, 2.9], ['Prades', 42.62, 2.42], ['Céret', 42.49, 2.75], ['Font-Romeu', 42.5, 2.04], ['Argelès', 42.55, 3.02], ['Rivesaltes', 42.77, 2.87]],
  occitanie: [['Perpignan', 42.7, 2.9], ['Montpellier', 43.61, 3.88], ['Toulouse', 43.6, 1.44], ['Nîmes', 43.84, 4.36], ['Carcassonne', 43.21, 2.35], ['Rodez', 44.35, 2.57], ['Tarbes', 43.23, 0.08], ['Mende', 44.52, 3.5]],
  france: [['Paris', 48.86, 2.35], ['Lyon', 45.76, 4.84], ['Marseille', 43.3, 5.37], ['Bordeaux', 44.84, -0.58], ['Strasbourg', 48.57, 7.75], ['Lille', 50.63, 3.06], ['Brest', 48.39, -4.49], ['Nantes', 47.22, -1.55], ['Nice', 43.7, 7.27], ['Clermont-Ferrand', 45.78, 3.08], ['Toulouse', 43.6, 1.44], ['Dijon', 47.32, 5.04], ['Perpignan', 42.7, 2.9]],
};

/** Carré le plus proche d'un lieu (à moins de 10 km). */
export function carreDe(c: Pick<CarteEpoque, 'lat' | 'lon'>, lat: number, lon: number): number | null {
  let [mieux, d] = [-1, Infinity];
  const k = Math.cos((lat * Math.PI) / 180);
  for (let i = 0; i < c.lat.length; i++) {
    const dy = c.lat[i] - lat;
    const dx = (c.lon[i] - lon) * k;
    const x = dx * dx + dy * dy;
    if (x < d) [mieux, d] = [i, x];
  }
  return mieux >= 0 && Math.sqrt(d) * 111 < 10 ? mieux : null;
}
/** Départements de la zone (toute la France : null). */
export const DEPS_ZONE: Record<ZoneHiver, Set<string> | null> = {
  po: new Set(['66']),
  occitanie: new Set(['09', '11', '12', '30', '31', '32', '34', '46', '48', '65', '66', '81', '82']),
  france: null,
};
/** « dans les Pyrénées-Orientales », « en Occitanie », « en France ». */
export const CHEZ_CARTE: Record<ZoneHiver, string> = { po: 'dans les Pyrénées-Orientales', occitanie: 'en Occitanie', france: 'en France' };
const dansZone = (z: ZoneHiver, dep: string | undefined) => {
  const d = DEPS_ZONE[z];
  return !d || (!!dep && d.has(dep));
};

/** Valeur affichée d'un carré : pluie (mm ou % de la normale) ou jours de neige. */
export function valeurEpoque(c: CarteEpoque, ch: Pick<ChoixEpoque, 'pct'>, i: number): number | null {
  const v = c.v[i];
  if (v == null) return null;
  if (!ch.pct) return v;
  const n = c.normale?.[i];
  return n == null || n <= 0 ? null : (v / n) * 100;
}

/** Classes de couleur : seuils (bas de chaque classe) et couleurs. */
export interface Echelle { seuils: number[]; couleurs: string[]; unite: string }
export function echelleEpoque(ch: Pick<ChoixEpoque, 'type' | 'pct'>, c: CarteEpoque): Echelle {
  if (ch.type === 'neige') {
    const max = Math.max(0, ...c.v.map((x) => x ?? 0));
    const seuils = max > 40 ? [1, 5, 10, 20, 40, 60, 80] : max > 14 ? [1, 3, 5, 10, 15, 20, 30] : [1, 2, 3, 5, 7, 10, 14];
    return { seuils, couleurs: ['#e0f2fe', '#bae6fd', '#7dd3fc', '#38bdf8', '#0284c7', '#1e40af', '#4c1d95'], unite: 'j' };
  }
  if (ch.pct) return { seuils: [0, 25, 50, 75, 90, 110, 125, 150, 200], couleurs: ['#7f3b08', '#b35806', '#e08214', '#fdb863', '#f2efe6', '#a6dba0', '#5aae61', '#2166ac', '#053061'], unite: '%' };
  const max = Math.max(0, ...c.v.map((x) => x ?? 0));
  const seuils = max > 250 ? [1, 10, 25, 50, 100, 150, 200, 300] : max > 100 ? [1, 5, 10, 20, 40, 60, 100, 150] : [1, 2, 5, 10, 20, 30, 50, 75];
  return { seuils, couleurs: ['#e0f3f8', '#c6e3f5', '#9ecae1', '#6baed6', '#3182bd', '#08519c', '#54278f', '#3f007d'], unite: 'mm' };
}
export function couleurEpoque(e: Echelle, v: number | null): string | null {
  if (v == null || v < e.seuils[0]) return e.unite === '%' && v != null ? e.couleurs[0] : null;
  let k = 0;
  while (k + 1 < e.seuils.length && v >= e.seuils[k + 1]) k++;
  return e.couleurs[k];
}

export interface BilanEpoque {
  /** Moyenne de la zone : mm, % de la normale ou jours de neige ; part de la zone enneigée au moins un jour. */
  moyenne: number | null;
  pct: number | null;
  enneige: number | null;
  /** Plus forte valeur de la zone, et son département. */
  max: { v: number; dep: string } | null;
  villes: { nom: string; lat: number; lon: number; v: number | null }[];
}
export function bilanEpoque(c: CarteEpoque, ch: ChoixEpoque, zone: ZoneHiver): BilanEpoque {
  let [s, sn, n, neige] = [0, 0, 0, 0];
  let max: { v: number; i: number } | null = null;
  for (let i = 0; i < c.v.length; i++) {
    const v = c.v[i];
    if (v == null || !dansZone(zone, c.dep[i])) continue;
    s += v;
    sn += c.normale?.[i] ?? 0;
    n++;
    if (v > 0) neige++;
    if (!max || v > max.v) max = { v, i };
  }
  const villes = VILLES_EPOQUE[zone].map(([nom, lat, lon]) => {
    const i = carreDe(c, lat, lon);
    return { nom, lat, lon, v: i == null ? null : valeurEpoque(c, ch, i) };
  });
  return {
    moyenne: n ? s / n : null,
    pct: n && c.normale && sn > 0 ? (s / sn) * 100 : null,
    enneige: n ? (neige / n) * 100 : null,
    max: max ? { v: max.v, dep: DEPARTEMENTS_FR[c.dep[max.i]] ?? '' } : null,
    villes,
  };
}

const mm = (v: number) => `${Math.round(v).toLocaleString('fr-FR')}\u00a0mm`;
export function titreEpoque(ch: ChoixEpoque, zone: ZoneHiver): string {
  const chez = CHEZ_CARTE[zone];
  if (ch.episode) return typographieFr(ch.type === 'pluie' ? `${periodeCourte(ch)} :\nla pluie ${chez}` : `${periodeCourte(ch)} :\nla neige ${chez}`);
  return typographieFr(`Hiver ${nomHiver(ch)} :\n${ch.type === 'pluie' ? 'la pluie' : 'la neige'} ${chez}`);
}
/** « Du 17 au 19 décembre 1997 ». */
const periodeCourte = (ch: Pick<ChoixEpoque, 'du' | 'au'>) => {
  const p = periodePluie(ch);
  return p.charAt(0).toUpperCase() + p.slice(1);
};
export function sousEpoque(ch: ChoixEpoque, l: LigneHiver | null, b: BilanEpoque | null): string {
  const nino = l ? `hiver du grand El Niño ${nomHiver(l)} (${ecart(l.pic, 2)})` : '';
  if (ch.type === 'pluie')
    return typographieFr(
      ch.pct
        ? `Pluie ${periodePluie(ch)} par rapport à la normale 1991-2020${b?.pct != null ? ` : ${Math.round(b.pct)}\u00a0% en moyenne` : ''} ; ${nino}`
        : `Pluie tombée ${periodePluie(ch)}${b?.moyenne != null ? ` : ${mm(b.moyenne)} en moyenne` : ''} ; ${nino}`
    );
  return typographieFr(`Jours avec au moins 1 cm de neige au sol ${periodePluie(ch)} ; ${nino}`);
}
export function sourceEpoque(ch: ChoixEpoque): string {
  return typographieFr(
    `Source : réanalyse SIM2 de Météo-France (Safran-Isba, carrés de 8 km, valeurs de chaque jour)${ch.type === 'neige' ? ', neige au sol d’au moins 1 cm' : ch.pct ? ', normale 1991-2020 des mêmes dates' : ''} ; NOAA CPC pour l’indice RONI.`
  );
}
export function casesEpoque(ch: ChoixEpoque, l: LigneHiver | null, b: BilanEpoque | null, zone: ZoneHiver): CasesClimat {
  const cases: CaseClimat[] = [];
  if (l) cases.push({ nom: l.enCours ? 'Hiver en cours' : 'Hiver', valeur: nomHiver(l), detail: `El Niño ${ecart(l.pic, 2)}`, ton: 'chaleur' });
  const ou = zone === 'france' ? 'moyenne France' : zone === 'po' ? 'moyenne P.-O.' : 'moyenne Occitanie';
  if (b?.moyenne != null) {
    if (ch.type === 'pluie') {
      cases.push({ nom: 'Pluie', valeur: mm(b.moyenne), detail: ou, ton: 'pluie' });
      if (b.pct != null) cases.push({ nom: 'Normale', valeur: `${Math.round(b.pct)}\u00a0%`, detail: 'de la pluie normale', ton: b.pct >= 100 ? 'pluie' : 'chaleur' });
      if (b.max) cases.push({ nom: 'Le plus arrosé', valeur: mm(b.max.v), detail: b.max.dep || 'dans la zone', ton: 'pluie' });
    } else {
      cases.push({ nom: 'Neige au sol', valeur: `${b.enneige != null ? Math.round(b.enneige) : 0}\u00a0%`, detail: 'de la zone, au moins un jour', ton: 'gel' });
      cases.push({ nom: 'En moyenne', valeur: `${b.moyenne.toFixed(1).replace('.', ',')}\u00a0j`, detail: ou, ton: 'gel' });
      const v0 = b.villes[0];
      if (v0?.v != null) cases.push({ nom: `À ${v0.nom}`, valeur: `${Math.round(v0.v)}\u00a0j`, detail: 'de neige au sol', ton: 'gel' });
    }
  }
  return { annee: cases.slice(0, 4), jours: [], records: [] };
}
export function texteEpoque(ch: ChoixEpoque, l: LigneHiver | null, b: BilanEpoque | null, zone: ZoneHiver): string {
  const villes = (b?.villes ?? []).filter((v) => v.v != null);
  const val = (v: number) => (ch.type === 'neige' ? `${Math.round(v)} jour${Math.round(v) > 1 ? 's' : ''} de neige au sol` : ch.pct ? `${Math.round(v)} % de la normale` : mm(v));
  return typographieFr(
    [
      titreEpoque(ch, zone).replace('\n', ' '),
      '',
      sousEpoque(ch, l, b) + '.',
      '',
      ...villes.map((v) => `${v.nom} : ${val(v.v!)}`),
    ].join('\n')
  );
}
