import { typographieFr } from './affiche-textes';
import { DEPARTEMENTS_FR } from './departements-fr';
import type { CaseClimat, CasesClimat } from './fiche-climat';
import type { GrilleEurope } from './isobares';
import type { LimitePrevue, PointLimite } from './pluie-neige';

/**
 * Bulletin « Neige possible le 31 décembre » (façon bulletin télé) : zones de neige, de pluie abondante et de verglas par département,
 * d'après les prévisions de Météo-France commune par commune (ARPEGE : limite pluie-neige et eau de la journée ; AROME puis ARPEGE : verglas
 * de la nuit qui précède), avec la dépression et le flux d'air froid à 1 500 m du modèle européen (CEP : pression, température et géopotentiel
 * à 850 hPa). Tout est calculé ; les textes restent modifiables avant l'export.
 */

export type TypeZone = 'neige' | 'pluie' | 'verglas';
export interface PointVerglasBulletin { dep: string; lat: number; lon: number; /** Niveau de verglas de la nuit (0 à 4). */ v: number }
export interface StatsDep { dep: string; lat: number; lon: number; n: number; neige: number; eau90: number; eauMax: number; limites: number[]; verglas: number }
export interface ZoneBulletin {
  type: TypeZone;
  deps: string[];
  /** Point de l'étiquette : centre du département le plus central de la zone. */
  lat: number;
  lon: number;
  titre: string;
  detail: string;
  /** Pictos de la zone (un par grand morceau), le premier près de l'étiquette. */
  pictos: { lat: number; lon: number }[];
}
export interface Fleche { points: { lat: number; lon: number }[]; titre: string; detail: string }
export interface Centre { type: 'D' | 'A'; lat: number; lon: number; hpa: number }
/** Vent à 1 500 m sur une grille régulière (m/s vers l'est et vers le nord), pour l'animation du flux. */
export interface ChampVent { lat0: number; lon0: number; pas: number; nLat: number; nLon: number; u: number[]; v: number[] }
/** Ce qui tombe sur un département dans la journée : force 1 (un peu), 2 (modéré), 3 (beaucoup). */
export interface PluieDep { dep: string; type: 'neige' | 'pluie'; force: 1 | 2 | 3 }
export interface Bulletin {
  jour: string;
  zones: ZoneBulletin[];
  fleches: Fleche[];
  centres: Centre[];
  /** Plus basse limite où il neige, et le lieu. */
  neigeBasse: { alt: number; nom: string } | null;
  pluieMax: { mm: number; nom: string } | null;
  depsVerglas: number;
  /** Vent à 1 500 m autour de la France (CEP), null sans données. */
  vent: ChampVent | null;
  /** Départements où il pleut ou neige (au moins 2 mm sur un point sur dix). */
  pluies: PluieDep[];
}
export interface ReglagesBulletin { seuilPluie: number }

const quantile = (v: number[], q: number) => {
  if (!v.length) return NaN;
  const t = [...v].sort((a, b) => a - b);
  return t[Math.min(t.length - 1, Math.max(0, Math.round(q * (t.length - 1))))];
};
const km = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => Math.hypot((a.lat - b.lat) * 111, (a.lon - b.lon) * 111 * Math.cos(((a.lat + b.lat) / 2) * (Math.PI / 180)));
/** Il neige à ce point : de l'eau tombe, et le modèle voit de la neige au sol ou la limite passe sous le point. */
export const neigeIci = (p: PointLimite) => p.eau >= 1 && (p.neige || (p.limite != null && p.limite <= p.alt));

export function statsDepartements(points: PointLimite[], verglas: PointVerglasBulletin[] | null): StatsDep[] {
  const par = new Map<string, PointLimite[]>();
  for (const p of points) par.set(p.dep, [...(par.get(p.dep) ?? []), p]);
  const glace = new Map<string, number[]>();
  for (const v of verglas ?? []) glace.set(v.dep, [...(glace.get(v.dep) ?? []), v.v]);
  return [...par.entries()].map(([dep, l]) => {
    const neigeux = l.filter(neigeIci);
    const g = glace.get(dep) ?? [];
    return {
      dep,
      lat: l.reduce((s, p) => s + p.lat, 0) / l.length,
      lon: l.reduce((s, p) => s + p.lon, 0) / l.length,
      n: l.length,
      neige: neigeux.length / l.length,
      eau90: quantile(l.map((p) => p.eau), 0.9),
      eauMax: Math.max(...l.map((p) => p.eau)),
      limites: neigeux.map((p) => p.limite ?? p.alt),
      verglas: g.length ? g.filter((x) => x >= 2).length / g.length : 0,
    };
  });
}

/** Départements voisins (centres à moins de 130 km) d'un même type : une zone d'un seul tenant. */
function regrouper(deps: StatsDep[]): StatsDep[][] {
  const restes = new Set(deps);
  const groupes: StatsDep[][] = [];
  for (const d of deps) {
    if (!restes.has(d)) continue;
    restes.delete(d);
    const g = [d];
    for (let i = 0; i < g.length; i++)
      for (const e of [...restes])
        if (km(g[i], e) < 130) {
          restes.delete(e);
          g.push(e);
        }
    groupes.push(g);
  }
  return groupes.sort((a, b) => b.length - a.length);
}

const arrondi = (v: number, pas: number) => Math.round(v / pas) * pas;
/** « 1 100 » : espace insécable des milliers (toutes les polices des affiches l'ont). */
export const nombre = (v: number) => String(Math.round(v)).replace(/\B(?=(\d{3})+$)/g, '\u00a0');
const fourchette = (a: number, b: number, unite: string) => (a >= b ? `${nombre(a)} ${unite}` : `${nombre(a)} à ${nombre(b)} ${unite}`);

function zoneDe(type: TypeZone, g: StatsDep[]): ZoneBulletin {
  const c = { lat: g.reduce((s, d) => s + d.lat, 0) / g.length, lon: g.reduce((s, d) => s + d.lon, 0) / g.length };
  const coeur = g.reduce((m, d) => (km(d, c) < km(m, c) ? d : m));
  const pictos = [coeur];
  for (const d of [...g].sort((a, b) => km(b, coeur) - km(a, coeur))) if (pictos.length < 3 && pictos.every((p) => km(p, d) > 170)) pictos.push(d);
  let titre = '';
  let detail = '';
  if (type === 'neige') {
    const l = g.flatMap((d) => d.limites);
    const [bas, haut] = [arrondi(quantile(l, 0.1), 100), arrondi(quantile(l, 0.9), 100)];
    titre = bas < 150 ? 'Neige jusqu’en plaine' : 'Neige possible';
    detail = bas < 150 ? (haut >= 300 ? `surtout au-dessus de ${nombre(haut)} m` : 'faible épaisseur') : `dès ${fourchette(bas, haut, 'm')}`;
  } else if (type === 'pluie') {
    const e = g.map((d) => d.eau90);
    titre = 'Pluie abondante';
    detail = fourchette(arrondi(quantile(e, 0.25), 5), arrondi(Math.max(...e), 5), 'mm');
  } else {
    titre = 'Risque de verglas';
    detail = 'nuit et matin';
  }
  return { type, deps: g.map((d) => d.dep), lat: coeur.lat, lon: coeur.lon, titre, detail, pictos: pictos.map(({ lat, lon }) => ({ lat, lon })) };
}

export function zonesBulletin(stats: StatsDep[], r: ReglagesBulletin): ZoneBulletin[] {
  const neige = stats.filter((d) => d.neige >= 0.2);
  const pluie = stats.filter((d) => d.neige < 0.2 && d.eau90 >= r.seuilPluie);
  const verglas = stats.filter((d) => d.verglas >= 0.2);
  // Un département seul compte s'il est vraiment touché ; sinon une zone commence à deux départements.
  const garder = (g: StatsDep[], fort: (d: StatsDep) => boolean) => g.length >= 2 || fort(g[0]);
  return [
    ...regrouper(neige).filter((g) => garder(g, (d) => d.neige >= 0.5)).slice(0, 3).map((g) => zoneDe('neige', g)),
    ...regrouper(pluie).filter((g) => garder(g, (d) => d.eau90 >= r.seuilPluie * 1.5)).slice(0, 2).map((g) => zoneDe('pluie', g)),
    ...regrouper(verglas).filter((g) => garder(g, (d) => d.verglas >= 0.5)).slice(0, 2).map((g) => zoneDe('verglas', g)),
  ];
}

/** Lecteur bilinéaire d'une grille régulière du sud au nord (valeurs × 10). */
function lecteur(g: { lat0: number; lon0: number; pas: number; nLat: number; nLon: number }, v: (number | null)[]) {
  return (lat: number, lon: number): number | null => {
    const fi = (lat - g.lat0) / g.pas;
    const fj = (lon - g.lon0) / g.pas;
    if (fi < 0 || fj < 0 || fi > g.nLat - 1 || fj > g.nLon - 1) return null;
    const [i, j] = [Math.min(g.nLat - 2, Math.floor(fi)), Math.min(g.nLon - 2, Math.floor(fj))];
    const [a, b] = [fi - i, fj - j];
    const q = [v[i * g.nLon + j], v[i * g.nLon + j + 1], v[(i + 1) * g.nLon + j], v[(i + 1) * g.nLon + j + 1]];
    if (q.some((x) => x == null)) return null;
    const [p00, p01, p10, p11] = q as number[];
    return ((1 - a) * ((1 - b) * p00 + b * p01) + a * ((1 - b) * p10 + b * p11)) / 10;
  };
}

/** Vent géostrophique à 850 hPa (m/s vers l'est, vers le nord), d'après le géopotentiel (m). */
export function ventGeostrophique(z: (lat: number, lon: number) => number | null, lat: number, lon: number): [number, number] | null {
  const d = 0.5;
  const [n, s, e, o] = [z(lat + d, lon), z(lat - d, lon), z(lat, lon + d), z(lat, lon - d)];
  if (n == null || s == null || e == null || o == null) return null;
  const f = 2 * 7.292e-5 * Math.sin(lat * (Math.PI / 180));
  const dy = 2 * d * 111_000;
  const dx = dy * Math.cos(lat * (Math.PI / 180));
  return [(-9.81 / f) * ((n - s) / dy), (9.81 / f) * ((e - o) / dx)];
}

const DIRECTIONS = ['nord', 'nord-est', 'est', 'sud-est', 'sud', 'sud-ouest', 'ouest', 'nord-ouest'];
/** D'où vient le vent (« nord-est ») pour un vent qui souffle vers (u, v). */
export const origine = (u: number, v: number) => DIRECTIONS[Math.round((((Math.atan2(-u, -v) * 180) / Math.PI + 360) % 360) / 45) % 8];
const degres = (t: number) => `${t < 0 ? '−' : ''}${Math.abs(Math.round(t))}°C`;

/**
 * Flèche du flux d'air qui arrive sur la zone : on remonte le vent à 1 500 m sur 600 km depuis la zone, puis la flèche suit le vent jusqu'à
 * 60 km de la zone. Titre selon la température à 1 500 m au départ : air polaire (−5°C et moins), air froid (moins de 0°C), sinon le seul flux.
 */
export function flecheVers(air: NonNullable<GrilleEurope['air']>, g: Pick<GrilleEurope, 'lat0' | 'lon0'>, cible: { lat: number; lon: number }): Fleche | null {
  const grille = { lat0: g.lat0, lon0: g.lon0, pas: air.pas, nLat: air.nLat, nLon: air.nLon };
  const z = lecteur(grille, air.z);
  const t = lecteur(grille, air.t);
  const chemin = [cible];
  let p = cible;
  for (let k = 0; k < 12; k++) {
    const w = ventGeostrophique(z, p.lat, p.lon);
    if (!w || Math.hypot(w[0], w[1]) < 3) break;
    const n = Math.hypot(w[0], w[1]);
    // 50 km en remontant le vent.
    p = { lat: p.lat - (w[1] / n) * (50 / 111), lon: p.lon - (w[0] / n) * (50 / (111 * Math.cos(p.lat * (Math.PI / 180)))) };
    chemin.push(p);
  }
  if (chemin.length < 7) return null;
  // La pointe s'arrête 100 km avant le cœur de la zone : elle ne cache pas ses villes.
  const aller = chemin.reverse().slice(0, -2);
  const [a, b] = [aller[0], aller[aller.length - 1]];
  const ta = t(a.lat, a.lon);
  const [u, v] = [b.lon - a.lon, b.lat - a.lat];
  const dir = origine(u * Math.cos(((a.lat + b.lat) / 2) * (Math.PI / 180)), v);
  if (ta == null) return null;
  const de = /^[eo]/.test(dir) ? `d’${dir}` : `de ${dir}`;
  const titre = ta <= -5 ? `Air polaire ${de}` : ta < 0 ? `Air froid ${de}` : `Flux ${de}`;
  return { points: aller, titre, detail: `${degres(ta)} à 1 500 m` };
}

/** Vent géostrophique à 1 500 m tous les 0,25° sur la France et ses abords ; null si la grille ne couvre pas la France. */
export function champVent(air: NonNullable<GrilleEurope['air']>, g: Pick<GrilleEurope, 'lat0' | 'lon0'>, cadre = { sud: 40, nord: 52.5, ouest: -7, est: 11.5 }, pas = 0.25): ChampVent | null {
  const z = lecteur({ lat0: g.lat0, lon0: g.lon0, pas: air.pas, nLat: air.nLat, nLon: air.nLon }, air.z);
  const [nLat, nLon] = [Math.round((cadre.nord - cadre.sud) / pas) + 1, Math.round((cadre.est - cadre.ouest) / pas) + 1];
  const u: number[] = [];
  const v: number[] = [];
  let manque = 0;
  for (let i = 0; i < nLat; i++)
    for (let j = 0; j < nLon; j++) {
      const w = ventGeostrophique(z, cadre.sud + i * pas, cadre.ouest + j * pas);
      if (!w) manque++;
      // Le vent géostrophique s'emballe dans les creux très serrés : borné à 45 m/s.
      const n = w ? Math.hypot(w[0], w[1]) : 0;
      const k = n > 45 ? 45 / n : 1;
      u.push(w ? Math.round(w[0] * k * 10) / 10 : 0);
      v.push(w ? Math.round(w[1] * k * 10) / 10 : 0);
    }
  return manque > (nLat * nLon) / 4 ? null : { lat0: cadre.sud, lon0: cadre.ouest, pas, nLat, nLon, u, v };
}

/** Pluie ou neige par département : neige si la zone de neige le retient (un point sur cinq), sinon pluie ; force selon l'eau d'un point sur dix. */
export function pluiesDepartements(stats: StatsDep[]): PluieDep[] {
  return stats
    .filter((d) => d.eau90 >= 2)
    .map((d) => ({ dep: d.dep, type: d.neige >= 0.2 ? ('neige' as const) : ('pluie' as const), force: d.eau90 >= 20 ? (3 as const) : d.eau90 >= 8 ? (2 as const) : (1 as const) }));
}

/** Dépression (au plus 1 008 hPa) et anticyclone (au moins 1 025 hPa) les plus marqués autour de la France, s'ils sont dans le cadre. */
export function centresPression(g: GrilleEurope, cadre = { sud: 39, nord: 55, ouest: -10, est: 14 }): Centre[] {
  const p = (i: number, j: number) => g.p[i * g.nLon + j];
  const sortie: Centre[] = [];
  for (const type of ['D', 'A'] as const) {
    let meilleur: Centre | null = null;
    for (let i = 2; i < g.nLat - 2; i++)
      for (let j = 2; j < g.nLon - 2; j++) {
        const [lat, lon] = [g.lat0 + i * g.pas, g.lon0 + j * g.pas];
        if (lat < cadre.sud || lat > cadre.nord || lon < cadre.ouest || lon > cadre.est) continue;
        const v = p(i, j);
        if (v == null) continue;
        let extreme = true;
        // Extremum sur un carré d'environ 300 km.
        for (let di = -6; di <= 6 && extreme; di++)
          for (let dj = -8; dj <= 8 && extreme; dj++) {
            const w = i + di >= 0 && i + di < g.nLat && j + dj >= 0 && j + dj < g.nLon ? p(i + di, j + dj) : null;
            if (w != null && (type === 'D' ? w < v : w > v)) extreme = false;
          }
        const hpa = v / 10;
        if (!extreme || (type === 'D' ? hpa > 1008 : hpa < 1025)) continue;
        if (!meilleur || (type === 'D' ? hpa < meilleur.hpa : hpa > meilleur.hpa)) meilleur = { type, lat, lon, hpa: Math.round(hpa) };
      }
    if (meilleur) sortie.push(meilleur);
  }
  return sortie;
}

export function bulletin(l: LimitePrevue, verglas: PointVerglasBulletin[] | null, air: GrilleEurope | null, r: ReglagesBulletin): Bulletin {
  const stats = statsDepartements(l.points, verglas);
  const zones = zonesBulletin(stats, r);
  const neigeux = l.points.filter(neigeIci).filter((p) => p.hab >= 2000);
  const bas = neigeux.reduce<PointLimite | null>((m, p) => (!m || (p.limite ?? p.alt) < (m.limite ?? m.alt) ? p : m), null);
  const mouille = l.points.filter((p) => p.hab >= 2000).reduce<PointLimite | null>((m, p) => (!m || p.eau > m.eau ? p : m), null);
  const cible = zones.find((z) => z.type === 'neige') ?? zones.find((z) => z.type === 'pluie');
  const fleche = air?.air && cible ? flecheVers(air.air, air, cible) : null;
  return {
    jour: l.jour,
    zones,
    fleches: fleche ? [fleche] : [],
    centres: air ? centresPression(air) : [],
    neigeBasse: bas ? { alt: arrondi(Math.max(0, bas.limite ?? bas.alt), 100), nom: bas.nom } : null,
    pluieMax: mouille && mouille.eau >= 5 ? { mm: Math.round(mouille.eau), nom: mouille.nom } : null,
    depsVerglas: stats.filter((d) => d.verglas >= 0.2).length,
    vent: air?.air ? champVent(air.air, air) : null,
    pluies: pluiesDepartements(stats),
  };
}

const dateLongue = (iso: string, annee = false) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', ...(annee ? { year: 'numeric' } : {}), timeZone: 'UTC' }).replace(/(^| )1 (?=\p{L})/u, '$11er ');

export function titreBulletin(b: Bulletin): string {
  const types = new Set(b.zones.map((z) => z.type));
  const quoi = types.has('neige') ? (b.zones.some((z) => z.titre.includes('plaine')) ? 'Neige jusqu’en plaine' : 'Neige possible') : types.has('pluie') ? 'Pluie abondante' : types.has('verglas') ? 'Risque de verglas' : 'Pas de neige prévue';
  return typographieFr(`${quoi}\nle ${dateLongue(b.jour)}`);
}
export function sousBulletin(b: Bulletin): string {
  const morceaux = [
    ...(b.fleches[0] ? [`${b.fleches[0].titre.replace(/ (de |d’).*/, '')} (${b.fleches[0].detail})`] : []),
    ...b.zones.filter((z) => z.type === 'neige').slice(0, 1).map((z) => `neige ${z.detail}`),
    ...b.zones.filter((z) => z.type === 'pluie').slice(0, 1).map((z) => `pluie abondante (${z.detail})`),
    ...(b.zones.some((z) => z.type === 'verglas') ? ['risque de verglas'] : []),
  ];
  const s = morceaux.join(' · ');
  return typographieFr(s ? s.charAt(0).toUpperCase() + s.slice(1) : 'Pas de neige ni de pluie abondante prévues en plaine');
}
const passage = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : `${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'numeric', timeZone: 'Europe/Paris' })} à ${d.toLocaleTimeString('fr-FR', { hour: 'numeric', timeZone: 'Europe/Paris' }).replace(/\s*h$/, '')}h00`;
};
export const sourceBulletin = (l: LimitePrevue, avecCep: boolean) =>
  typographieFr(`Source : Météo-France (${l.modele}, calcul du ${passage(l.passage)}) pour la neige, la pluie et le verglas${avecCep ? ', CEP (ECMWF) pour la pression et l’air à 1 500 m' : ''}. Neige : là où le modèle voit de la neige au sol ou une limite pluie-neige sous le relief. Zones regroupées par département.`);

export function casesBulletin(b: Bulletin): CasesClimat {
  const d = b.centres.find((c) => c.type === 'D');
  const cases: CaseClimat[] = [
    ...(b.neigeBasse ? [{ nom: 'Neige dès', valeur: `${nombre(b.neigeBasse.alt)} m`, detail: b.neigeBasse.nom, ton: 'gel' as const }] : []),
    ...(b.pluieMax ? [{ nom: 'Le plus d’eau', valeur: `${b.pluieMax.mm} mm`, detail: b.pluieMax.nom, ton: 'pluie' as const }] : []),
    ...(b.depsVerglas ? [{ nom: 'Verglas', valeur: `${b.depsVerglas} dép.`, detail: 'nuit et matin', ton: 'vent' as const }] : []),
    ...(d ? [{ nom: 'Dépression', valeur: `${nombre(d.hpa)} hPa`, detail: 'au plus creux', ton: 'chaleur' as const }] : []),
  ];
  return { annee: cases.slice(0, 4), jours: [], records: [] };
}

export function texteBulletin(b: Bulletin): string {
  return typographieFr([
    titreBulletin(b).replace('\n', ' '), '',
    ...b.fleches.map((f) => `${f.titre} : ${f.detail}.`),
    ...b.zones.map((z) => `${z.titre} (${z.detail}) : ${z.deps.map((d) => DEPARTEMENTS_FR[d] ?? d).join(', ')}.`),
    ...(b.neigeBasse ? [`Neige au plus bas vers ${nombre(b.neigeBasse.alt)} m (${b.neigeBasse.nom}).`] : []),
    ...(b.pluieMax ? [`Le plus d’eau : ${b.pluieMax.mm} mm à ${b.pluieMax.nom}.`] : []),
    '', 'Prévision des modèles : à suivre, elle peut encore changer.',
  ].join('\n'));
}
