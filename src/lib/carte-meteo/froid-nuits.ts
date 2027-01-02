/**
 * « Le froid qui arrive » : la température minimale prévue des 7 prochaines nuits, commune par commune sur la zone, la moyenne de la
 * zone face à sa normale, la nuit la plus froide et la commune la plus froide. Calcul pur et textes (le serveur : /api/froid-nuits/).
 */
import type { CasesClimat } from './fiche-climat';
import { degres, virgule } from './tour-meteo';

/** « 2 103 m » (espace insécable entre les milliers). */
export const altitudeFroid = (alt: number) => `${String(alt).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0')}\u00a0m`;
/** « −7,4°C » : le vrai signe moins. */
export const deg = (x: number | null) => degres(x).replace('-', '−');

export interface PointFroid {
  nom: string;
  dep: string;
  lat: number;
  lon: number;
  /** Altitude de la commune (m). */
  alt: number;
}

export interface NuitFroid {
  /** Jour du matin (AAAA-MM-JJ) : la nuit va de 18h00 la veille à 9h00 ce jour-là. */
  jour: string;
  /** Modèles retenus pour cette nuit. */
  modeles: string;
  /** Mini de chaque point (°C, au dixième), dans l'ordre des points. */
  tn: (number | null)[];
  /** Normale des minimales de la zone ce jour-là (stations de basse altitude). */
  normale: number | null;
}

export interface DonneesFroid {
  nuits: NuitFroid[];
  source: string;
}

/** Au-dessus, un point ne compte pas dans la moyenne comparée à la normale (les stations des normales sont en plaine). */
export const ALTITUDE_PLAINE = 400;

export interface BilanNuit {
  nuit: NuitFroid;
  /** Moyenne des points de plaine (ou de tous, s'il y en a moins de trois). */
  moyenne: number;
  ecart: number | null;
  /** Point le plus froid de la nuit. */
  mini: { i: number; v: number };
  /** Part des points sous 0°C (0 à 1). */
  gel: number;
}

export interface BilanFroid {
  nuits: BilanNuit[];
  /** Nuit la plus froide (moyenne de plaine). */
  froide: BilanNuit;
  /** Point le plus froid des 7 nuits. */
  record: { i: number; v: number; nuit: BilanNuit };
  plusGelee: BilanNuit;
}

const moy = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length;
const r1 = (x: number) => Math.round(x * 10) / 10;

export function bilanFroid(points: PointFroid[], d: DonneesFroid): BilanFroid | null {
  const plaine = points.map((p, i) => (p.alt <= ALTITUDE_PLAINE ? i : -1)).filter((i) => i >= 0);
  const nuits = d.nuits.flatMap((nuit): BilanNuit[] => {
    const ok = nuit.tn.map((v, i) => [v, i] as const).filter((x): x is readonly [number, number] => x[0] != null);
    if (ok.length < Math.max(2, points.length * 0.8)) return [];
    const bas = ok.filter(([, i]) => plaine.includes(i));
    const base = bas.length >= 3 ? bas : ok;
    const m = r1(moy(base.map(([v]) => v)));
    const mini = ok.reduce((a, b) => (b[0] < a[0] ? b : a));
    return [{ nuit, moyenne: m, ecart: nuit.normale == null ? null : r1(m - nuit.normale), mini: { i: mini[1], v: mini[0] }, gel: ok.filter(([v]) => v <= 0).length / ok.length }];
  });
  if (nuits.length < 3) return null;
  const froide = nuits.reduce((a, b) => (b.moyenne < a.moyenne ? b : a));
  const rec = nuits.reduce((a, b) => (b.mini.v < a.mini.v ? b : a));
  return { nuits, froide, record: { ...rec.mini, nuit: rec }, plusGelee: nuits.reduce((a, b) => (b.gel > a.gel ? b : a)) };
}

const JOURS = 'dimanche lundi mardi mercredi jeudi vendredi samedi'.split(' ');
const MOIS = 'janvier février mars avril mai juin juillet août septembre octobre novembre décembre'.split(' ');
const jourSemaine = (j: string) => JOURS[new Date(`${j}T12:00:00Z`).getUTCDay()];
const veille = (j: string) => new Date(Date.parse(`${j}T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
/** « la nuit de mardi à mercredi ». */
export const nomNuit = (j: string) => `la nuit de ${jourSemaine(veille(j))} à ${jourSemaine(j)}`;
/** « mar. → mer. » */
export const nuitCourte = (j: string) => `${jourSemaine(veille(j)).slice(0, 3)}. → ${jourSemaine(j).slice(0, 3)}.`;
/** « du 5 au 6 janvier », « du 31 décembre au 1er janvier ». */
export function datesNuit(j: string): string {
  const v = veille(j);
  const n = (x: string) => (Number(x.slice(8, 10)) === 1 ? '1er' : String(Number(x.slice(8, 10))));
  return v.slice(5, 7) === j.slice(5, 7) ? `du ${n(v)} au ${n(j)} ${MOIS[Number(j.slice(5, 7)) - 1]}` : `du ${n(v)} ${MOIS[Number(v.slice(5, 7)) - 1]} au ${n(j)} ${MOIS[Number(j.slice(5, 7)) - 1]}`;
}
/** Écart signé : « +1,2°C », « −2,3°C ». */
export const ecartDegres = (x: number) => `${x > 0.05 ? '+' : x < -0.05 ? '−' : ''}${virgule(Math.abs(x))}°C`;
const majuscule = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function titreFroid(points: PointFroid[], d: DonneesFroid): string {
  const b = bilanFroid(points, d);
  if (!b) return 'Le froid des prochaines nuits';
  const p = points[b.record.i];
  const jusqua = `jusqu’à ${deg(b.record.v)} à ${p.nom}${p.alt >= 1000 ? ` (${altitudeFroid(p.alt)})` : ''}`;
  const e = b.froide.ecart;
  if (e != null && e <= -2) return b.froide === b.nuits[0] ? `Nuit froide : ${jusqua}` : `Le froid arrive : ${jusqua} ${nomNuit(b.record.nuit.nuit.jour)}`;
  if (b.plusGelee.gel >= 0.3) return `Des gelées cette semaine : ${jusqua}`;
  if (b.nuits.every((n) => n.ecart != null && n.ecart >= 2)) return 'Des nuits douces pour la saison cette semaine';
  return `Des nuits de saison : ${jusqua}`;
}
export function sousFroid(lieu: string, d: DonneesFroid): string {
  const a = d.nuits[0]?.jour;
  const z = d.nuits[d.nuits.length - 1]?.jour;
  return a && z ? `Températures minimales des ${d.nuits.length} prochaines nuits ${lieu}, ${datesNuit(a).replace(/ au .*$/, '')} au ${datesNuit(z).replace(/^du .*? au /, '')}` : '';
}
export function sourceFroid(d: DonneesFroid): string {
  return `${d.source}. Minimales de 18h00 à 9h00. Normales : stations de Météo-France de basse altitude (1991-2020).`;
}

export function casesFroid(points: PointFroid[], d: DonneesFroid): CasesClimat {
  const b = bilanFroid(points, d);
  if (!b) return { annee: [], jours: [], records: [] };
  const p = points[b.record.i];
  const annee: CasesClimat['annee'] = [
    { nom: 'Nuit la plus froide', valeur: deg(b.froide.moyenne), detail: `${nomNuit(b.froide.nuit.jour).replace('la nuit de ', '')}${b.froide.ecart != null ? ` · ${ecartDegres(b.froide.ecart)} / normale` : ''}`, ton: 'gel' },
    { nom: 'Le plus froid', valeur: deg(b.record.v), detail: `${p.nom} (${altitudeFroid(p.alt)})`, ton: 'gel' },
  ];
  if (b.plusGelee.gel > 0) annee.push({ nom: 'Communes sous 0°C', valeur: `${Math.round(b.plusGelee.gel * 100)} %`, detail: nomNuit(b.plusGelee.nuit.jour).replace('la nuit de ', ''), ton: 'gel' });
  else {
    const douce = b.nuits.reduce((a, c) => (c.moyenne > a.moyenne ? c : a));
    annee.push({ nom: 'Nuit la plus douce', valeur: deg(douce.moyenne), detail: nomNuit(douce.nuit.jour).replace('la nuit de ', ''), ton: 'temperature' });
  }
  return { annee, jours: [], records: [] };
}

export function texteFroid(points: PointFroid[], d: DonneesFroid, lieu: string): string {
  const b = bilanFroid(points, d);
  if (!b) return '';
  const p = points[b.record.i];
  const l: string[] = [`🥶 ${titreFroid(points, d)}`, ''];
  l.push(`❄️ ${majuscule(nomNuit(b.froide.nuit.jour))} sera la plus froide ${lieu} : ${deg(b.froide.moyenne)} en moyenne en plaine${b.froide.ecart != null ? `, ${ecartDegres(b.froide.ecart)} par rapport à la normale` : ''}.`);
  l.push(`📍 Le plus froid : ${deg(b.record.v)} à ${p.nom} (${altitudeFroid(p.alt)}), ${nomNuit(b.record.nuit.nuit.jour)}.`);
  if (b.plusGelee.gel > 0) l.push(`🧊 Jusqu’à ${Math.round(b.plusGelee.gel * 100)} % des communes sous 0°C ${nomNuit(b.plusGelee.nuit.jour)}.`);
  l.push('', 'Nuit après nuit :');
  for (const n of b.nuits) l.push(`• ${majuscule(nomNuit(n.nuit.jour).replace('la nuit de ', ''))} : ${deg(n.moyenne)}${n.ecart != null ? ` (${ecartDegres(n.ecart)})` : ''}, mini ${deg(n.mini.v)} à ${points[n.mini.i].nom}`);
  return l.join('\n');
}
