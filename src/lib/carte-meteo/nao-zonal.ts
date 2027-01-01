/**
 * « NAO et flux zonal » : l'indice d'oscillation nord-atlantique (NOAA, observé puis prévu par l'ensemble GEFS) et la force du flux
 * d'ouest en altitude sur l'Atlantique et l'Europe (vent d'ouest moyen à 500 hPa), sur un même graphique. Calcul pur et textes.
 */
import type { CasesClimat } from './fiche-climat';

export interface JourNao {
  /** AAAA-MM-JJ. */
  jour: string;
  /** Indice NAO observé (NOAA CPC, CDAS). */
  obs: number | null;
  /** Prévision GEFS : moyenne des membres, et 10 % / 90 % des membres. */
  moyenne: number | null;
  bas: number | null;
  haut: number | null;
  /** Vent d'ouest moyen à 500 hPa (km/h ; négatif : vent d'est), entre 45°N et 55°N, de 20°W à 10°E. */
  zonal: number | null;
  /** Le vent d'ouest est prévu (et non analysé). */
  zonalPrevu: boolean;
}

export interface DonneesNao {
  jours: JourNao[];
  /** Jour d'initialisation de la prévision GEFS (AAAA-MM-JJ). */
  depart: string;
  aujourdhui: string;
  source: string;
}

const MOIS = 'janvier février mars avril mai juin juillet août septembre octobre novembre décembre'.split(' ');
export function dateNao(j: string, avecMois = true): string {
  const n = Number(j.slice(8, 10));
  return `${n === 1 ? '1er' : n}${avecMois ? ` ${MOIS[Number(j.slice(5, 7)) - 1]}` : ''}`;
}
const virgule = (x: number, d = 1) => (Object.is(Number(x.toFixed(d)), -0) ? 0 : x).toFixed(d).replace('.', ',').replace(/^-(0,0+)$/, '$1');
export const signe = (x: number) => (Math.abs(x) < 0.05 ? '0,0' : `${x > 0 ? '+' : ''}${virgule(x)}`);

/** Phase de la NAO, en clair. */
export function phaseNao(v: number): string {
  if (v >= 1) return 'NAO nettement positive';
  if (v >= 0.4) return 'NAO positive';
  if (v > -0.4) return 'NAO neutre';
  if (v > -1) return 'NAO négative';
  return 'NAO nettement négative';
}
/** Ce que la phase donne en France, en hiver surtout. */
export function effetNao(v: number): string {
  if (v >= 0.4) return 'flux d’ouest actif : temps doux et perturbé, tempêtes possibles au nord';
  if (v > -0.4) return 'pas de tendance franche';
  return 'blocage possible : air plus froid et sec, parfois neige en plaine';
}
export function flux(v: number): string {
  if (v >= 60) return 'flux d’ouest rapide';
  if (v >= 30) return 'flux d’ouest modéré';
  if (v >= 10) return 'flux d’ouest faible';
  return 'flux d’ouest en panne (blocage)';
}

export interface BilanNao {
  dernierObs: JourNao | null;
  /** Prévision la plus lointaine. */
  fin: JourNao | null;
  /** Moyenne prévue sur les 15 jours. */
  moyennePrevue: number | null;
  zonalMoyenPrevu: number | null;
  /** Jour de la NAO prévue la plus basse. */
  creux: JourNao | null;
}

const moy = (l: number[]) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : null);

export function bilanNao(d: DonneesNao): BilanNao {
  const obs = d.jours.filter((j) => j.obs != null);
  const prevus = d.jours.filter((j) => j.jour > d.aujourdhui && j.moyenne != null);
  const zp = d.jours.filter((j) => j.zonalPrevu && j.zonal != null && j.jour > d.aujourdhui);
  return {
    dernierObs: obs[obs.length - 1] ?? null,
    fin: prevus[prevus.length - 1] ?? null,
    moyennePrevue: moy(prevus.map((j) => j.moyenne!)),
    zonalMoyenPrevu: moy(zp.map((j) => j.zonal!)),
    creux: prevus.reduce<JourNao | null>((a, b) => (!a || b.moyenne! < a.moyenne! ? b : a), null),
  };
}

export function titreNao(d: DonneesNao): string {
  const b = bilanNao(d);
  if (b.moyennePrevue == null) return 'NAO et flux d’ouest';
  // La tendance d'abord : de la dernière observation à la fin de la prévision.
  const depuis = b.dernierObs?.obs;
  const vers = b.fin?.moyenne;
  if (depuis != null && vers != null && depuis - vers >= 0.8) return vers <= -0.4 ? 'La NAO plonge : vers un blocage' : 'La NAO redescend : le flux d’ouest faiblit';
  if (depuis != null && vers != null && vers - depuis >= 0.8) return vers >= 0.4 ? 'La NAO remonte : le flux d’ouest revient' : 'La NAO remonte : le blocage se desserre';
  if (b.moyennePrevue <= -0.4) return 'NAO négative : le flux d’ouest s’essouffle';
  if (b.moyennePrevue >= 0.4) return 'NAO positive : le flux d’ouest reste actif';
  return 'NAO neutre : pas de régime franc';
}
export function sousNao(d: DonneesNao): string {
  const a = d.jours[0]?.jour;
  const z = d.jours[d.jours.length - 1]?.jour;
  return a && z ? `Indice NAO et vent d’ouest en altitude, du ${dateNao(a, a.slice(5, 7) !== z.slice(5, 7))} au ${dateNao(z)}` : '';
}
export function sourceNao(d: DonneesNao): string {
  return `${d.source}. Vent d’ouest moyen à 500 hPa (vers 5 500 m) entre 45°N et 55°N, de 20°W à 10°E.`;
}

export function casesNao(d: DonneesNao): CasesClimat {
  const b = bilanNao(d);
  const annee: CasesClimat['annee'] = [];
  if (b.dernierObs?.obs != null) annee.push({ nom: `NAO au ${dateNao(b.dernierObs.jour)}`, valeur: signe(b.dernierObs.obs), detail: phaseNao(b.dernierObs.obs), ton: 'temperature' });
  if (b.moyennePrevue != null) annee.push({ nom: 'NAO prévue (15 jours)', valeur: signe(b.moyennePrevue), detail: phaseNao(b.moyennePrevue), ton: b.moyennePrevue < 0 ? 'gel' : 'pluie' });
  if (b.zonalMoyenPrevu != null) annee.push({ nom: 'Vent d’ouest prévu', valeur: `${Math.round(b.zonalMoyenPrevu)} km/h`, detail: flux(b.zonalMoyenPrevu), ton: 'vent' });
  return { annee, jours: [], records: [] };
}

export function texteNao(d: DonneesNao): string {
  const b = bilanNao(d);
  const l: string[] = ['🌀 NAO et flux d’ouest : où va la circulation atlantique ?', ''];
  if (b.dernierObs?.obs != null) l.push(`📈 Indice NAO au ${dateNao(b.dernierObs.jour)} : ${signe(b.dernierObs.obs)} (${phaseNao(b.dernierObs.obs).replace('NAO ', '')}).`);
  if (b.moyennePrevue != null) l.push(`🔮 Sur les 15 prochains jours, l’ensemble américain GEFS prévoit en moyenne ${signe(b.moyennePrevue)} : ${effetNao(b.moyennePrevue)}.`);
  if (b.creux?.moyenne != null && b.creux.moyenne <= -0.4) l.push(`❄️ Creux prévu vers le ${dateNao(b.creux.jour)} (${signe(b.creux.moyenne)}).`);
  if (b.zonalMoyenPrevu != null) l.push(`💨 Vent d’ouest en altitude : ${Math.round(b.zonalMoyenPrevu)} km/h en moyenne, ${flux(b.zonalMoyenPrevu)}.`);
  l.push('', 'NAO positive : l’anticyclone des Açores et la dépression d’Islande sont bien marqués, le flux d’ouest apporte douceur et pluie. NAO négative : le flux se bloque, l’air froid peut descendre sur l’Europe.');
  return l.join('\n');
}
