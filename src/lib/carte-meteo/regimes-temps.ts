/**
 * « Régimes de temps » : chaque jour, la circulation en altitude sur l'Atlantique et l'Europe rangée dans l'un des sept régimes de
 * l'ECMWF (ou aucun), pour les jours passés (analyse) et, en part des 51 membres de l'ensemble ECMWF, pour les 15 prochains jours.
 * Classement, calcul du bilan et textes ; le classement tourne côté serveur (route /api/regimes-temps/).
 */
import type { CasesClimat } from './fiche-climat';
import { BIAIS_Z500, CENTRES_REGIMES, LATS_REGIMES, NORMALES_Z500 } from './regimes-temps-donnees';

export interface Regime {
  id: string;
  /** « le régime zonal » : avec son article. */
  nom: string;
  /** Nom court, pour la légende. */
  court: string;
  /** Ce qu'il donne en France, en hiver. */
  effet: string;
  emoji: string;
  clair: string;
  sombre: string;
}

/** Ordre fixe (couleurs et empilement) : du flux d'ouest aux blocages. */
export const REGIMES: Regime[] = [
  { id: 'ZO', nom: 'le régime zonal', court: 'Zonal (flux d’ouest)', effet: 'flux d’ouest doux, venté et pluvieux', emoji: '🌬️', clair: '#257de0', sombre: '#338ced' },
  { id: 'AT', nom: 'le creux atlantique', court: 'Creux atlantique', effet: 'flux de sud-ouest doux et perturbé', emoji: '🌧️', clair: '#f47230', sombre: '#e76624' },
  { id: 'ScTr', nom: 'le creux scandinave', court: 'Creux scandinave', effet: 'flux de nord frais, averses et neige en montagne', emoji: '🌨️', clair: '#00b894', sombre: '#00a888' },
  { id: 'AR', nom: 'la dorsale atlantique', court: 'Dorsale atlantique', effet: 'flux de nord-ouest frais, averses au nord', emoji: '🌦️', clair: '#f2a600', sombre: '#d28e05' },
  { id: 'EuBL', nom: 'le blocage européen', court: 'Blocage européen', effet: 'anticyclone sur la France, temps sec, gelées et grisaille', emoji: '🌫️', clair: '#ee7fac', sombre: '#e24d8b' },
  { id: 'ScBL', nom: 'le blocage scandinave', court: 'Blocage scandinave', effet: 'flux d’est, froid sec, vague de froid possible', emoji: '🥶', clair: '#008a17', sombre: '#0aac23' },
  { id: 'GL', nom: 'le blocage groenlandais', court: 'Blocage groenlandais', effet: 'NAO négative, l’air froid peut descendre sur l’Europe', emoji: '❄️', clair: '#6a4ce2', sombre: '#9887ef' },
];
/** Neuvième part : aucun régime ne ressort. */
export const SANS_REGIME = { court: 'Sans régime net', clair: '#9aa3b2', sombre: '#6b7891' };
/** En dessous de cette corrélation avec le régime le plus proche, le jour reste sans régime. */
export const SEUIL_REGIME = 0.35;

const POIDS = LATS_REGIMES.flatMap((a) => Array(7).fill(Math.sqrt(Math.cos((a * Math.PI) / 180))) as number[]);

/** Normale du jour, interpolée entre les milieux de mois. */
function normale(i: number, jour: string): number {
  const m = Number(jour.slice(5, 7)) - 1;
  const f = (Number(jour.slice(8, 10)) - 15) / 30.5;
  const a = NORMALES_Z500[i][m];
  const b = NORMALES_Z500[i][(m + (f >= 0 ? 1 : 11)) % 12];
  return a + (b - a) * Math.abs(f);
}

function correlation(x: number[], y: number[]): number {
  const n = x.length;
  const mx = x.reduce((a, b) => a + b, 0) / n;
  const my = y.reduce((a, b) => a + b, 0) / n;
  let s = 0;
  let sx = 0;
  let sy = 0;
  for (let i = 0; i < n; i++) {
    s += (x[i] - mx) * (y[i] - my);
    sx += (x[i] - mx) ** 2;
    sy += (y[i] - my) ** 2;
  }
  return sx && sy ? s / Math.sqrt(sx * sy) : 0;
}

/** Régime d'un champ de géopotentiel à 500 hPa (49 points, en m) : son indice dans REGIMES, ou −1 sans régime net. */
export function classerRegime(z: number[], jour: string): number {
  const ecart = z.map((v, i) => (v - normale(i, jour) - BIAIS_Z500[i]) * POIDS[i]);
  let meilleur = -1;
  let r = -Infinity;
  CENTRES_REGIMES.forEach((c, k) => {
    const v = correlation(ecart, c.map((x, i) => x * POIDS[i]));
    if (v > r) {
      r = v;
      meilleur = k;
    }
  });
  return r >= SEUIL_REGIME ? meilleur : -1;
}

export interface JourRegime {
  /** AAAA-MM-JJ. */
  jour: string;
  /** Jour analysé (un seul régime), sinon prévu par l'ensemble. */
  passe: boolean;
  /** Part de chaque régime en %, dans l'ordre de REGIMES, puis sans régime (8 valeurs, total 100). */
  parts: number[];
  /** Nombre de membres classés (1 pour un jour passé). */
  membres: number;
}

export interface DonneesRegimes {
  jours: JourRegime[];
  aujourdhui: string;
  source: string;
}

const MOIS = 'janvier février mars avril mai juin juillet août septembre octobre novembre décembre'.split(' ');
export function dateRegime(j: string, avecMois = true): string {
  const n = Number(j.slice(8, 10));
  return `${n === 1 ? '1er' : n}${avecMois ? ` ${MOIS[Number(j.slice(5, 7)) - 1]}` : ''}`;
}
const majuscule = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export interface Tendance {
  /** Indice dans REGIMES, −1 sans régime net. */
  regime: number;
  /** Part moyenne des membres, en %. */
  part: number;
  debut: string;
  fin: string;
  /** Régime suivant quand il talonne le premier (moins de 8 points d'écart). */
  second: { regime: number; part: number } | null;
}
export interface BilanRegimes {
  /** Régime d'aujourd'hui (le plus probable). */
  actuel: Tendance | null;
  semaine1: Tendance | null;
  semaine2: Tendance | null;
}

/** Régime le plus fréquent sur un ensemble de jours (sans régime net : seulement s'il l'emporte sur tous). */
function dominant(jours: JourRegime[]): Tendance | null {
  if (!jours.length) return null;
  const moy = REGIMES.map((_, k) => jours.reduce((a, j) => a + j.parts[k], 0) / jours.length);
  const sans = jours.reduce((a, j) => a + j.parts[7], 0) / jours.length;
  const k = moy.indexOf(Math.max(...moy));
  const autre = moy.map((v, i) => [v, i] as const).filter(([, i]) => i !== k).sort((a, b) => b[0] - a[0])[0];
  const second = sans <= moy[k] && autre && moy[k] - autre[0] < 8 && autre[0] >= 15 ? { regime: autre[1], part: Math.round(autre[0]) } : null;
  return { regime: sans > moy[k] ? -1 : k, part: Math.round(sans > moy[k] ? sans : moy[k]), debut: jours[0].jour, fin: jours[jours.length - 1].jour, second };
}

export function bilanRegimes(d: DonneesRegimes): BilanRegimes {
  const prevus = d.jours.filter((j) => !j.passe && j.jour > d.aujourdhui);
  return {
    actuel: dominant(d.jours.filter((j) => j.jour === d.aujourdhui)),
    semaine1: dominant(prevus.slice(0, 7)),
    semaine2: dominant(prevus.slice(7, 14)),
  };
}

export const nomRegime = (k: number) => (k < 0 ? 'pas de régime net' : REGIMES[k].nom);
/** « du 2 au 8 janvier », « du 28 décembre au 3 janvier ». */
export const periodeRegime = (t: Tendance) => `du ${dateRegime(t.debut, t.debut.slice(5, 7) !== t.fin.slice(5, 7))} au ${dateRegime(t.fin)}`;
export const effetRegime = (k: number) => (k < 0 ? 'temps changeant, sans tendance franche' : REGIMES[k].effet);
/** « 45 % des scénarios » : la part, lue sur les 51 membres. */
const scenarios = (p: number) => `${p} % des scénarios`;

export function titreRegimes(d: DonneesRegimes): string {
  const b = bilanRegimes(d);
  const s1 = b.semaine1;
  if (!s1) return 'Régimes de temps : la tendance';
  if (s1.regime < 0 || s1.part < 35) return 'Régimes de temps : pas de tendance franche la semaine prochaine';
  if (s1.second) return `${REGIMES[s1.regime].court.replace(' (flux d’ouest)', '')} ou ${REGIMES[s1.second.regime].court.replace(' (flux d’ouest)', '').toLowerCase()} : la semaine hésite`;
  if (b.actuel && b.actuel.regime === s1.regime) return `${majuscule(REGIMES[s1.regime].nom)} s’installe pour la semaine`;
  return `${majuscule(REGIMES[s1.regime].nom)} en vue la semaine prochaine`;
}
export function sousRegimes(d: DonneesRegimes): string {
  const a = d.jours[0]?.jour;
  const z = d.jours[d.jours.length - 1]?.jour;
  return a && z ? `Régimes de temps sur l’Atlantique et l’Europe, du ${dateRegime(a, a.slice(5, 7) !== z.slice(5, 7))} au ${dateRegime(z)}` : '';
}
export function sourceRegimes(d: DonneesRegimes): string {
  return `${d.source}. Classement Alertes-Météo en sept régimes (méthode de l’ECMWF), écarts aux normales NCEP 1991-2020 du géopotentiel à 500 hPa.`;
}

export function casesRegimes(d: DonneesRegimes): CasesClimat {
  const b = bilanRegimes(d);
  const annee: CasesClimat['annee'] = [];
  const ligne = (nom: string, t: Tendance | null, avecPart: boolean) => {
    if (!t) return;
    const lib = t.regime < 0 ? 'Sans régime net' : REGIMES[t.regime].court.replace(' (flux d’ouest)', '');
    const detail = t.second ? `${t.part} %, ou ${REGIMES[t.second.regime].court.replace(' (flux d’ouest)', '').toLowerCase()} ${t.second.part} %` : avecPart ? `${scenarios(t.part)} · ${effetRegime(t.regime)}` : effetRegime(t.regime);
    annee.push({ nom, valeur: lib, detail, ton: t.regime === 0 || t.regime === 1 ? 'pluie' : t.regime >= 4 ? 'gel' : 'vent' });
  };
  ligne('Aujourd’hui', b.actuel, false);
  ligne(b.semaine1 ? majuscule(periodeRegime(b.semaine1)) : '', b.semaine1, true);
  ligne(b.semaine2 ? majuscule(periodeRegime(b.semaine2)) : '', b.semaine2, true);
  return { annee, jours: [], records: [] };
}

export function texteRegimes(d: DonneesRegimes): string {
  const b = bilanRegimes(d);
  const l: string[] = ['🧭 Régimes de temps : quelle circulation sur l’Europe ces deux prochaines semaines ?', ''];
  if (b.actuel) l.push(`📍 Aujourd’hui, ${nomRegime(b.actuel.regime)} : ${effetRegime(b.actuel.regime)}.`);
  const semaine = (s: Tendance, loin: boolean) => {
    const emoji = s.regime < 0 ? '🔀' : REGIMES[s.regime].emoji;
    const duel = s.second ? ` talonné par ${nomRegime(s.second.regime)} (${s.second.part} %)` : '';
    const fin = loin ? ', une tendance encore fragile à cette échéance' : ` : ${effetRegime(s.regime)}`;
    return `${emoji} ${majuscule(periodeRegime(s))}, ${nomRegime(s.regime)} (${scenarios(s.part)})${duel}${fin}.`;
  };
  if (b.semaine1) l.push(semaine(b.semaine1, false));
  if (b.semaine2) l.push(semaine(b.semaine2, true));
  l.push('', 'Chaque scénario de l’ensemble ECMWF (51 au total) est rangé dans l’un des sept grands régimes de temps de l’Atlantique et de l’Europe. Plus une couleur occupe la barre, plus le régime est probable ce jour-là.');
  return l.join('\n');
}
