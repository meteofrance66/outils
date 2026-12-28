import { pictoDepuisPrevision } from './pictos';
import { REGIONS_FR, REGION_PAR_DEPARTEMENT } from './regions-fr';
import type { PointCarte } from './previsions-modeles';

/** Ce qu'une planche « jours » retient d'un point de prévision (léger, pour passer du serveur au navigateur). */
export interface PointJour {
  code: string;
  nom: string;
  lat: number;
  lon: number;
  maxi: number | null;
  mini: number | null;
  codeJournee: number | null;
  nuagesJournee: number | null;
  pluieJournee: number | null;
  voileJournee?: boolean;
  /** Picto déjà choisi (moyenne d'une zone) ; sinon déduit du temps du point. */
  picto?: string;
  /** Rafale maximale de la journée (km/h) et direction d'où vient le vent (degrés). */
  rafale?: number | null;
  direction?: number | null;
  /** Risque d'orage (0 à 4), neige fraîche de la journée (cm) et gel (minimale à 0°C ou moins). */
  orage?: number | null;
  neige?: number | null;
  gel?: boolean;
  /** Valeurs par moment de la journée (matin, après-midi, soirée, nuit) : voir pointDeLaPeriode. */
  periodes?: Partial<Record<PeriodeJour, ValeursPeriode>>;
}

export type PeriodeJour = 'matin' | 'apres-midi' | 'soiree' | 'nuit';
export type PeriodePlanche = PeriodeJour | 'journee' | 'apres-midi-mini-maxi';
interface ValeursPeriode {
  t: number | null;
  rafale: number | null;
  direction: number | null;
  code: number | null;
  nuages: number | null;
  pluie: number | null;
  voile?: boolean;
}

export const PERIODES_PLANCHE: { id: PeriodePlanche; libelle: string }[] = [
  { id: 'matin', libelle: 'Matin (T° et rafales)' },
  { id: 'apres-midi', libelle: 'Après-midi (T° et rafales)' },
  { id: 'apres-midi-mini-maxi', libelle: 'Après-midi avec mini et maxi' },
  { id: 'journee', libelle: 'Journée (mini / maxi)' },
  { id: 'soiree', libelle: 'Soirée (T° à 21 h et rafales)' },
  { id: 'nuit', libelle: 'Nuit (T° mini et rafales)' },
];

/**
 * Le point tel qu'il s'affiche pour la période choisie : picto, rafale et température du moment. Une seule température
 * (rangée en « maxi », ou en « mini » pour la nuit) sauf pour la journée et l'après-midi avec mini et maxi.
 */
export function pointDeLaPeriode(p: PointJour, periode: PeriodePlanche): PointJour {
  if (periode === 'journee' || p.picto) return p;
  const v = p.periodes?.[periode === 'apres-midi-mini-maxi' ? 'apres-midi' : periode];
  if (!v) return p;
  // Modèle à pas de 3 ou 6 h (CEP, GFS loin) : pas assez d'échéances pour le moment demandé, on garde les valeurs de la journée.
  const ciel = v.code != null || v.nuages != null || v.pluie != null;
  const temps = {
    ...(ciel ? { codeJournee: v.code, nuagesJournee: v.nuages, pluieJournee: v.pluie, voileJournee: v.voile } : {}),
    ...(v.rafale != null ? { rafale: v.rafale, direction: v.direction } : {}),
  };
  if (periode === 'apres-midi-mini-maxi') return { ...p, ...temps };
  if (periode === 'nuit') return { ...p, ...temps, maxi: null, mini: v.t ?? p.mini };
  return { ...p, ...temps, maxi: v.t, mini: null };
}

export function versPointJour(p: PointCarte): PointJour | null {
  if (p.lat == null || p.lon == null) return null;
  // Le temps de la journée (picto) est celui de 14 h à 18 h : nuages moyens, cumul de pluie sur ces heures (moyenne des modèles pour la
  // « Moyenne des modèles »). Sans ces valeurs (modèle à pas de 3 h ou 6 h), on garde celles de la journée de 7 h à 20 h.
  const creneau = p.nuagesVideo != null || p.pluieVideo != null || p.codeVideo != null;
  return {
    code: p.code,
    nom: p.nom,
    lat: p.lat,
    lon: p.lon,
    maxi: p.maxi,
    mini: p.mini,
    codeJournee: creneau ? p.codeVideo ?? null : p.codeJournee,
    nuagesJournee: creneau ? p.nuagesVideo ?? null : p.nuagesJournee,
    pluieJournee: creneau ? p.pluieVideo ?? null : p.pluieJournee,
    voileJournee: creneau ? p.voileVideo : p.voileJournee,
    rafale: p.rafaleJournee,
    direction: p.directionRafaleJournee,
    orage: p.orageJournee,
    neige: p.neigeJournee,
    gel: p.mini != null && p.mini <= 0,
    periodes: {
      matin: { t: p.tempMatin, rafale: p.rafaleMatin, direction: p.directionRafaleMatin, code: p.codeMatin, nuages: p.nuagesMatin, pluie: p.pluieMatin, voile: p.voileMatin },
      'apres-midi': { t: p.tempApresMidi, rafale: p.rafaleApresMidi, direction: p.directionRafaleApresMidi, code: p.codeApresMidi, nuages: p.nuagesApresMidi, pluie: p.pluieApresMidi, voile: p.voileApresMidi },
      soiree: { t: p.tempSoiree ?? null, rafale: p.rafaleSoiree ?? null, direction: p.directionRafaleSoiree ?? null, code: p.codeSoiree ?? null, nuages: p.nuagesSoiree ?? null, pluie: p.pluieSoiree ?? null, voile: p.voileSoiree },
      nuit: { t: p.tempNuit ?? null, rafale: p.rafaleNuit ?? null, direction: p.directionRafaleNuit ?? null, code: p.codeNuit ?? null, nuages: p.nuagesNuit ?? null, pluie: p.pluieNuit ?? null, voile: p.voileNuit },
    },
  };
}

/** Un seul picto (icônes Alertes Météo) pour la journée d'un point. */
export const pictoDuJour = (p: PointJour): string =>
  p.picto ??
  pictoDepuisPrevision({ code: p.codeJournee, nuages: p.nuagesJournee, pluie: p.pluieJournee, temperature: p.maxi, voile: p.voileJournee }, 'alertes') as string;

/** Quarts de la France (nord-ouest, nord-est, sud-ouest, sud-est) : coupés à 46,6° de latitude et 2,5° de longitude. */
export const QUARTS = ['NO', 'NE', 'SO', 'SE'] as const;
const quartDe = (p: PointJour) => `${p.lat >= 46.6 ? 'N' : 'S'}${p.lon >= 2.5 ? 'E' : 'O'}`;

const milieu = (v: number[]) => (Math.min(...v) + Math.max(...v)) / 2;

/** Un point pour un groupe de départements : températures moyennes, temps le plus fréquent, rafale la plus forte. */
function resumeGroupe(groupe: PointJour[], code: string, lat: number, lon: number): PointJour {
  const moyenne = (v: (number | null)[]) => {
    const n = v.filter((x): x is number => x != null);
    return n.length ? n.reduce((a, b) => a + b, 0) / n.length : null;
  };
  const comptes = new Map<string, number>();
  for (const p of groupe) {
    if (p.nuagesJournee == null && p.pluieJournee == null) continue;
    const pic = pictoDuJour(p);
    comptes.set(pic, (comptes.get(pic) ?? 0) + 1);
  }
  let picto: string | undefined;
  for (const [pic, n] of comptes) if (picto == null || n > (comptes.get(picto) ?? 0)) picto = pic;
  return {
    code,
    nom: code,
    lat,
    lon,
    maxi: moyenne(groupe.map((p) => p.maxi)),
    mini: moyenne(groupe.map((p) => p.mini)),
    codeJournee: null,
    nuagesJournee: null,
    pluieJournee: null,
    picto,
    orage: Math.max(0, ...groupe.map((p) => p.orage ?? 0)) || null,
    neige: Math.max(0, ...groupe.map((p) => p.neige ?? 0)) || null,
    // Le groupe gèle quand le gel touche au moins un tiers de ses départements.
    gel: groupe.filter((p) => p.gel).length * 3 >= groupe.length,
    rafale: Math.max(...groupe.map((p) => p.rafale ?? 0)) || null,
    direction: groupe.reduce<PointJour | null>((m, p) => ((p.rafale ?? 0) > (m?.rafale ?? 0) ? p : m), null)?.direction ?? null,
  };
}

/** Un point par quart, au milieu de l'étendue de ses départements (Corse exclue). */
export function pointsParQuart(points: PointJour[]): PointJour[] {
  return QUARTS.flatMap((q) => {
    const groupe = points.filter((p) => quartDe(p) === q);
    if (!groupe.length) return [];
    return [resumeGroupe(groupe, q, milieu(groupe.map((p) => p.lat)), milieu(groupe.filter((p) => !(p.lon > 8.3 && p.lat < 43.3)).map((p) => p.lon)))];
  });
}

/** Un point par région (code = nom de la région), au milieu de l'étendue de ses départements : mêmes valeurs que le tableau sous la planche. */
export function pointsParRegion(points: PointJour[]): PointJour[] {
  return REGIONS_FR.flatMap((r) => {
    const groupe = points.filter((p) => REGION_PAR_DEPARTEMENT[p.code] === r);
    return groupe.length ? [resumeGroupe(groupe, r, milieu(groupe.map((p) => p.lat)), milieu(groupe.map((p) => p.lon)))] : [];
  });
}

/** Boîte d'un picto et de ses étiquettes : point d'ancrage, demi-largeur, hauteur au-dessus et au-dessous de ce point. */
export interface BoitePicto {
  code: string;
  x: number;
  y: number;
  demi: number;
  haut: number;
  bas: number;
}

/**
 * Écarte les boîtes qui se recouvrent, du strict nécessaire, sans sortir du cadre. Rien n'est retiré.
 * Le résultat ne dépend que des boîtes données : mêmes boîtes, mêmes places d'un jour à l'autre.
 */
export function ecarterBoites(boites: BoitePicto[], cadre: { gauche: number; haut: number; droite: number; bas: number }): Map<string, { x: number; y: number }> {
  const b = boites.map((e) => ({ ...e }));
  const borner = (e: BoitePicto) => {
    e.x = Math.min(Math.max(e.x, cadre.gauche + e.demi), cadre.droite - e.demi);
    e.y = Math.min(Math.max(e.y, cadre.haut + e.haut), cadre.bas - e.bas);
  };
  b.forEach(borner);
  for (let tour = 0; tour < 400; tour++) {
    let bouge = false;
    for (let i = 0; i < b.length; i++) {
      for (let j = i + 1; j < b.length; j++) {
        const [p, q] = [b[i], b[j]];
        const dx = p.demi + q.demi - Math.abs(p.x - q.x);
        const [cp, cq] = [p.y + (p.bas - p.haut) / 2, q.y + (q.bas - q.haut) / 2];
        const dy = (p.haut + p.bas + q.haut + q.bas) / 2 - Math.abs(cp - cq);
        if (dx <= 0.5 || dy <= 0.5) continue;
        bouge = true;
        // Séparation par le chemin le plus court, moitié chacun.
        if (dx < dy) {
          const s = (p.x <= q.x ? -1 : 1) * (dx / 2) * 0.6;
          p.x += s;
          q.x -= s;
        } else {
          const s = (cp <= cq ? -1 : 1) * (dy / 2) * 0.6;
          p.y += s;
          q.y -= s;
        }
        borner(p);
        borner(q);
      }
    }
    if (!bouge) break;
  }
  return new Map(b.map((e) => [e.code, { x: e.x, y: e.y }]));
}

/** Déplacement maximal d'un picto de région, en part de la largeur de la France. */
export const ECART_MAX_REGION = 0.085;

/**
 * Places sans recouvrement ET sans éloigner un picto de sa région : si la place manque, tous les pictos rétrécissent ensemble
 * jusqu'à ce qu'aucun ne soit déplacé de plus de `ecartMax` pixels (une valeur posée sur la région voisine serait fausse).
 */
export function placerPres(boitesA: (echelle: number) => BoitePicto[], cadre: Parameters<typeof ecarterBoites>[1], ecartMax: number): { echelle: number; places: Map<string, { x: number; y: number }> } {
  let echelle = 1;
  for (;;) {
    const boites = boitesA(echelle);
    const places = ecarterBoites(boites, cadre);
    const pire = Math.max(0, ...boites.map((b) => Math.hypot(places.get(b.code)!.x - b.x, places.get(b.code)!.y - b.y)));
    if (pire <= ecartMax || echelle <= 0.4) return { echelle, places };
    echelle = Math.round((echelle - 0.05) * 100) / 100;
  }
}
