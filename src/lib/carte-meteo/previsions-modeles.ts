import { COORDS_DEPARTEMENTS } from './departements-coords';
import { ressenti } from './vent';
import { temperaturePlausible, ventPlausible } from './limites';

/**
 * Modèles proposés, lus dans les paquets départementaux publiés par les pipelines d'alertesmeteo-hub (voir `sources.ts`) :
 *   - arome : AROME 0,01° de Météo-France, pas horaire, 48 h ;
 *   - harmonie : HARMONIE-AROME du KNMI (Pays-Bas), pas horaire, 60 h ;
 *   - arpege : ARPEGE Europe 0,1° de Météo-France, pas horaire, ~102 h (jusqu'à J+3 complet) ;
 *   - cep : CEP, modèle du Centre européen (ECMWF IFS), pas de 3 h, 15 jours ;
 *   - gfs : GFS de la NOAA, pas de 3 h, 15 jours ;
 *   - aromeifs : AROME-IFS 2,5 km de Météo-France, pas horaire, 51 h ;
 *   - arpege025 : ARPEGE global 0,25° de Météo-France, ~102 h ;
 *   - icon : ICON global 13 km du DWD, pas horaire puis 3 h, 7 jours ;
 *   - ukmo : UKMO global 10 km du Met Office, 7 jours ;
 *   - aifs : AIFS (ECMWF, intelligence artificielle), pas de 6 h, 15 jours (sans rafales) ;
 *   - iconeu : ICON-EU 7 km du DWD, pas horaire, 5 jours (sans direction du vent ni neige) ;
 *   - wrf : WRF-ARW 12 km de MeteoGalicia, pas horaire, ~4 jours, Pyrénées-Orientales seulement.
 */
export type ModeleMeteo = 'moyenne' | 'arome' | 'aromeifs' | 'harmonie2km' | 'harmonie' | 'arpege' | 'arpege025' | 'icon' | 'ukmo' | 'iconeu' | 'iconch1' | 'iconch2' | 'wrf' | 'cep' | 'aifs' | 'gfs';
/** Modèles qui ont leurs propres fichiers de prévision (tous sauf la moyenne). */
export type ModeleSource = Exclude<ModeleMeteo, 'moyenne'>;
/** Modèles moyennés par « Moyenne des modèles » (Harmonie 2 km et WRF seulement là où ils sont publiés). */
// Les premiers (AROME, Harmonie…) servent de base : le vent et les identités de villes viennent du premier modèle disponible.
// Carte de France : seulement les cinq modèles d'origine. Onze modèles sur les 96 départements saturent le serveur (plus de 2 minutes à froid,
// plus de 700 Mo en mémoire) ; les départements et les régions, bien plus légers, utilisent toute la liste.
export const MODELES_MOYENNE_FRANCE: ModeleSource[] = ['arome', 'harmonie', 'arpege', 'cep', 'gfs'];
export const MODELES_MOYENNE: ModeleSource[] = ['arome', 'harmonie2km', 'harmonie', 'arpege', 'cep', 'gfs', 'aromeifs', 'arpege025', 'icon', 'ukmo', 'iconeu', 'wrf', 'aifs'];

/** Départements entièrement couverts par le domaine d'ICON-CH1 (index.json du dépôt ICON-CH-MeteoSwiss) ; ICON-CH2 n'a pas la Haute-Garonne (31). */
const ICON_CH_DEPARTEMENTS = ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12', '13', '15', '18', '19', '21', '23', '25', '26', '27', '28', '30', '31', '34', '36', '37', '38', '39', '41', '42', '43', '45', '46', '48', '51', '52', '54', '55', '57', '58', '60', '63', '66', '67', '68', '69', '70', '71', '72', '73', '74', '75', '76', '77', '78', '81', '82', '83', '84', '86', '87', '88', '89', '90', '91', '92', '93', '94', '95'];

export const MODELES: { id: ModeleMeteo; libelle: string; fournisseur: string; departements?: string[]; vueDepartement?: boolean }[] = [
  // Moyenne des modèles qui couvrent le jour, pour la France, une région ou un département (valeurs moyennées point par point).
  { id: 'moyenne', libelle: 'Moyenne des modèles', fournisseur: 'AROME, Harmonie, ARPEGE, CEP, GFS, AROME-IFS, ICON, UKMO, AIFS…' },
  { id: 'arome', libelle: 'AROME', fournisseur: 'Météo-France' },
  // HARMONIE DINI du DMI à 2 km, publié pour les Pyrénées-Orientales seulement (dépôt harmonie-dmi-2km).
  { id: 'harmonie2km', libelle: 'Harmonie DMI 2 km', fournisseur: 'Danemark, Pyrénées-Orientales', departements: ['66'] },
  { id: 'harmonie', libelle: 'Harmonie KNMI 5,5 km', fournisseur: 'Pays-Bas' },
  { id: 'arpege', libelle: 'ARPEGE', fournisseur: 'Météo-France' },
  { id: 'cep', libelle: 'CEP', fournisseur: 'ECMWF' },
  { id: 'gfs', libelle: 'GFS', fournisseur: 'NOAA' },
  // Autres modèles de l'application (app.alertes-meteo.com), publiés par les mêmes pipelines.
  { id: 'aromeifs', libelle: 'AROME-IFS 2,5 km', fournisseur: 'Météo-France' },
  { id: 'arpege025', libelle: 'ARPEGE 0,25°', fournisseur: 'Météo-France' },
  { id: 'icon', libelle: 'ICON global', fournisseur: 'DWD' },
  { id: 'ukmo', libelle: 'UKMO', fournisseur: 'Met Office' },
  { id: 'aifs', libelle: 'AIFS (IA)', fournisseur: 'ECMWF' },
  { id: 'iconeu', libelle: 'ICON-EU', fournisseur: 'DWD' },
  // ICON-CH1 et ICON-CH2 de MeteoSwiss (membre de contrôle), publiés pour les départements entièrement dans leur domaine (dépôt ICON-CH-MeteoSwiss).
  { id: 'iconch1', libelle: 'ICON-CH1 1 km', fournisseur: 'MeteoSwiss', departements: ICON_CH_DEPARTEMENTS },
  { id: 'iconch2', libelle: 'ICON-CH2 2 km', fournisseur: 'MeteoSwiss', departements: ICON_CH_DEPARTEMENTS.filter((d) => d !== '31') },
  // WRF 12 km de MeteoGalicia, publié pour les Pyrénées-Orientales seulement (dépôt WRF-MeteoGalicia-12-km).
  { id: 'wrf', libelle: 'WRF MeteoGalicia', fournisseur: 'MeteoGalicia', departements: ['66'] },
];

export const estModele = (v: string | null): v is ModeleMeteo => MODELES.some((m) => m.id === v);

/** Modèle publié pour cette zone ? (`dep` : département de la vue département, nul pour la France ou une région). */
export const modeleDisponible = (id: ModeleMeteo, dep: string | null): boolean => {
  const m = MODELES.find((x) => x.id === id);
  if (!m) return false;
  if (m.vueDepartement && dep == null) return false;
  return !m.departements || (dep != null && m.departements.includes(dep));
};

/** Modèle par défaut d'un département pour aujourd'hui : le plus fin disponible (Harmonie 2 km pour le 66), sinon Harmonie KNMI (France et régions). */
export const modeleParDefautJ0 = (dep: string | null): ModeleMeteo => (modeleDisponible('harmonie2km', dep) ? 'harmonie2km' : 'harmonie');

/**
 * Échéance maximale (jours à partir d'aujourd'hui) proposée selon le modèle. Harmonie (60 h) va jusqu'à J+2, dont la journée n'est couverte
 * qu'en partie (le passage de 01 h UTC s'arrête le samedi à 14 h) ; AROME (48 h) s'arrête à J+1 ; le CEP et GFS vont jusqu'à 15 jours
 * (J+15 n'a des données que selon l'heure du passage).
 */
export const ECHEANCE_MAX: Record<ModeleMeteo, number> = { moyenne: 1, arome: 1, aromeifs: 1, harmonie2km: 2, harmonie: 2, arpege: 3, arpege025: 3, icon: 6, ukmo: 6, iconeu: 4, iconch1: 1, iconch2: 4, wrf: 3, cep: 15, aifs: 14, gfs: 15 };

/**
 * Dernier jour (J+n) d'une période « sur une période » : les modèles à courte échéance (AROME 48 h, AROME-IFS 51 h, Harmonie 60 h)
 * vont un jour plus loin que leurs cartes de jour, jusqu'à la fin de leur échéance (la dernière journée n'est couverte qu'en partie).
 */
export const ECHEANCE_PERIODE_MAX: Record<ModeleMeteo, number> = { ...ECHEANCE_MAX, arome: 2, aromeifs: 2, harmonie2km: 2, harmonie: 2 };

/** Un point par département métropolitain (ou par ville), avec les valeurs de l'après-midi (15 h-18 h) et de la journée. */
export interface PointCarte {
  code: string;
  nom: string;
  /** Carte de France : commune dont viennent les valeurs du département (info-bulle, noms « Villes »). */
  ville?: string;
  /** Position de la commune (ville en vue département, commune représentative sinon) ; à défaut COORDS_DEPARTEMENTS. */
  lat?: number;
  lon?: number;
  /** Ville à toujours afficher en vue département. */
  prioritaire?: boolean;
  /** Vue département : picto au plus près de la ville même en bord de frontière ou de côte. */
  placeExacte?: boolean;
  /** Cartes de montagne : altitude (m) du point de grille du modèle. */
  altitude?: number;
  /** Ciel voilé (nuages hauts sans nuages bas ni moyens) le matin, l'après-midi et sur la journée. Absents des anciennes réponses. */
  voileMatin?: boolean;
  voileApresMidi?: boolean;
  /** Temps de 14 h à 18 h (pictos des vidéos) : code, nuages (%), pluie (mm) et ciel voilé. Absents des anciennes réponses. */
  codeVideo?: number | null;
  nuagesVideo?: number | null;
  pluieVideo?: number | null;
  voileVideo?: boolean;
  voileJournee?: boolean;
  mini: number | null;
  maxi: number | null;
  tempMatin: number | null;
  rafaleMatin: number | null;
  directionRafaleMatin: number | null;
  codeMatin: number | null;
  nuagesMatin: number | null;
  pluieMatin: number | null;
  tempApresMidi: number | null;
  rafaleApresMidi: number | null;
  rafaleJournee: number | null;
  /** Carte de France : rafale la plus forte des îles du département (Belle-Île, Ouessant, Ré…), à part de la sienne ; écrite « Loc. ». */
  rafaleIlesMatin?: number | null;
  rafaleIlesApresMidi?: number | null;
  rafaleIlesJournee?: number | null;
  rafaleIlesSoiree?: number | null;
  rafaleIlesNuit?: number | null;
  /** Météo de la semaine : rafale la plus forte de 8 h à 18 h (heure de Paris), moyenne entre la ville et l'endroit le plus venté à 7 km, et sa direction. */
  rafaleProche?: number | null;
  directionRafaleProche?: number | null;
  /** Direction du vent (degrés, d'où il vient) à l'heure de la rafale maximale. */
  directionRafaleApresMidi: number | null;
  directionRafaleJournee: number | null;
  /** Vent moyen (km/h) à l'heure de la rafale maximale : sert au ressenti (windchill) affiché avec le vent. */
  ventMatin: number | null;
  ventApresMidi: number | null;
  ventJournee: number | null;
  codeApresMidi: number | null;
  codeJournee: number | null;
  /** Nébulosité moyenne (%) et cumul de précipitations (mm) : de 15 h à 18 h, puis sur la journée (7 h-20 h pour le ciel). */
  nuagesApresMidi: number | null;
  pluieApresMidi: number | null;
  nuagesJournee: number | null;
  pluieJournee: number | null;
  /** Heure de Paris (0 à 23) de la maximale, de la minimale, de la température de l'après-midi et de la rafale la plus forte du jour. Absentes des anciennes réponses. */
  heuresJournee?: { tx: number | null; tn: number | null; tap: number | null; rafale: number | null };
  /** Pluie cumulée de 5 h à minuit (cartes en couleurs d'aujourd'hui, J0). Absente des anciennes réponses. */
  pluieDes5h?: number | null;
  /** Cartes infos : neige (mm d'eau, ~1 cm de neige par mm), risque d'orage (0 à 4, nul sans pluie), vent moyen max (km/h),
   * visibilité minimale (km) et température ressentie minimale (°C) de la journée. Absents des anciennes réponses. */
  neigeJournee?: number | null;
  orageJournee?: number | null;
  ventMaxJournee?: number | null;
  visibiliteMin?: number | null;
  ressentiMin?: number | null;
  /** Cumuls de pluie (mm) sur 3, 5, 10 et 16 jours à partir du jour demandé (null si la série ne couvre pas la période),
   * et dernière échéance prise en compte (ISO UTC). Absents des anciennes réponses. */
  /** Pluie (mm) dans les 24 et 36 prochaines heures, à partir de maintenant (pas de minuit). */
  pluie24h?: number | null;
  pluie36h?: number | null;
  /** De maintenant à la fin du run du modèle (AROME 48 h, Harmonie 60 h…) : pluie cumulée (mm), rafale la plus forte (km/h) et sa
   * direction, instant de départ (maintenant) et dernière échéance de la série (ISO UTC). */
  pluieRun?: number | null;
  rafaleRun?: number | null;
  directionRafaleRun?: number | null;
  debutRun?: string | null;
  finRun?: string | null;
  /** « À partir de maintenant » : de l'instant présent à minuit (fin du jour en cours, heure de Paris), pluie cumulée (mm), rafale la plus forte (km/h) et sa direction. */
  pluieMinuit?: number | null;
  rafaleMinuit?: number | null;
  directionRafaleMinuit?: number | null;
  pluieMinuitMax?: number | null;
  /** Neige fraîche (cm, estimée) dans les 36 prochaines heures. */
  neige36h?: number | null;
  /** Cartes de risque sur 24 h glissantes : rafale max, maxi, mini, orage (code max 0 à 4) et neige (mm) dans les 24 prochaines heures. */
  rafale24h?: number | null;
  maxi24h?: number | null;
  mini24h?: number | null;
  orage24h?: number | null;
  neige24h?: number | null;
  /**
   * Carte de France (un point par département) : cumul de pluie (mm) de la commune la plus arrosée du département, toutes ses
   * communes comptées (jour, 24 h et 36 h à partir de maintenant, période, 3, 5, 10 et 16 jours), voir pluiesMaximales. Absents des
   * points de ville (région, département) : la carte prend alors la valeur de la ville.
   */
  pluieJourneeMax?: number | null;
  pluie24hMax?: number | null;
  pluie36hMax?: number | null;
  pluiePeriodeMax?: number | null;
  pluie3jMax?: number | null;
  pluie5jMax?: number | null;
  pluie10jMax?: number | null;
  pluie16jMax?: number | null;
  pluie3j?: number | null;
  pluie5j?: number | null;
  pluie10j?: number | null;
  pluie16j?: number | null;
  /** Rafale la plus forte (km/h) sur 3, 5, 10 et 16 jours à partir du jour demandé, et sa direction (d'où vient le vent). */
  rafale3j?: number | null;
  rafale5j?: number | null;
  rafale10j?: number | null;
  rafale16j?: number | null;
  directionRafale3j?: number | null;
  directionRafale5j?: number | null;
  directionRafale10j?: number | null;
  directionRafale16j?: number | null;
  finPrevision?: string | null;
  /** Période choisie (du jour demandé au jour `fin` inclus, ?fin=) : pluie et neige cumulées, rafale la plus forte (et sa
   * direction), maximale la plus haute et minimale la plus basse ; dernière échéance prise en compte. */
  pluiePeriode?: number | null;
  neigePeriode?: number | null;
  rafalePeriode?: number | null;
  directionRafalePeriode?: number | null;
  maxiPeriode?: number | null;
  miniPeriode?: number | null;
  finPeriode?: string | null;
  /**
   * Carte « tendance » de la carte météo (2 ou 4 jours à partir d'un jour) : ce que chaque jour a donné pour le ciel, dans l'ordre,
   * pour choisir le picto qui domine. `maxi` et `mini` du point sont alors ceux de toute la période. Absent d'une carte d'un seul jour.
   */
  tendanceJours?: Pick<PointCarte, 'codeJournee' | 'nuagesJournee' | 'pluieJournee' | 'maxi' | 'voileJournee'>[];
  /** Soirée (18 h-22 h : température de 21 h) et nuit (22 h-6 h, du jour au lendemain : température minimale). Absents des anciennes réponses. */
  tempSoiree?: number | null;
  rafaleSoiree?: number | null;
  directionRafaleSoiree?: number | null;
  ventSoiree?: number | null;
  codeSoiree?: number | null;
  nuagesSoiree?: number | null;
  pluieSoiree?: number | null;
  voileSoiree?: boolean;
  tempNuit?: number | null;
  rafaleNuit?: number | null;
  directionRafaleNuit?: number | null;
  ventNuit?: number | null;
  codeNuit?: number | null;
  nuagesNuit?: number | null;
  pluieNuit?: number | null;
  voileNuit?: boolean;
  /** Vidéo « après-midi + nuit » : pluie cumulée (mm) et rafale la plus forte (km/h) de 14 h au lendemain 6 h. Absents des anciennes réponses. */
  pluieApresMidiNuit?: number | null;
  rafaleApresMidiNuit?: number | null;
}

/** Durées (jours) des cartes de cumul de pluie. */
export const DUREES_CUMUL = [3, 5, 10, 16] as const;
export type DureeCumul = (typeof DUREES_CUMUL)[number];
/** Durées (jours à partir d'aujourd'hui) des planches tendances. */
export const DUREES_TENDANCES = [2, 4, 6, 8, 10, 12, 14, 16] as const;
/**
 * Part minimale de la période que la série doit couvrir pour donner un cumul : le CEP s'arrête à 15 jours (≈ 14,5 jours
 * à partir de minuit selon le passage) ; un passage GFS publié tronqué (≈ 4 jours) ne donne pas de cumul sur 10 jours.
 */
const COUVERTURE_MIN_CUMUL = 0.85;
/** Série « à courte échéance » (AROME 48 h, AROME-IFS 51 h, Harmonie 60 h) : moins de 66 h entre sa première et sa dernière échéance. */
const ECHEANCE_COURTE_MS = 66 * 3_600_000;

/**
 * Fin d'une période : `fin` (minuit après son dernier jour), sauf pour une série à courte échéance qui ne couvre qu'en partie ce
 * dernier jour : la période s'arrête alors à sa dernière échéance (« jusqu'à la fin du modèle »), au lieu de donner une carte vide.
 */
function finEffectivePeriode(premiere: number, derniereSerie: number, derniereFenetre: number | null, fin: number): number {
  const courte = derniereSerie - premiere <= ECHEANCE_COURTE_MS;
  return courte && derniereFenetre != null && derniereFenetre < fin && derniereFenetre > fin - 86_400_000 ? derniereFenetre : fin;
}

/** Codes départementaux dans l'ordre officiel (01 … 19, 2A, 2B, 21 … 95) : les clés « 10 », « 11 »… passeraient sinon devant « 01 ». */
const rang = (code: string) => (code === '2A' ? 19.1 : code === '2B' ? 19.2 : Number(code));
export const CODES_DEPARTEMENTS = Object.keys(COORDS_DEPARTEMENTS).sort((a, b) => rang(a) - rang(b));

/** Série de prévisions d'un lieu, pas à pas (les tableaux sont alignés sur `t`). */
export interface Serie {
  /** Instants des échéances, ISO UTC (ex. 2026-10-03T12:00:00Z). */
  t: string[];
  temp: (number | null)[];
  pluie: (number | null)[];
  nuages: (number | null)[];
  /** Vent à 10 m : direction (degrés), vent moyen et rafale (km/h). */
  direction: (number | null)[];
  vent: (number | null)[];
  rafale: (number | null)[];
  /** Risque d'orage (code de 0 à 4 ; 3 et plus = orage probable), neige (mm) et visibilité (km). */
  orage: (number | null)[];
  neige: (number | null)[];
  visibilite: (number | null)[];
  /** Nébulosité des nuages hauts et la plus forte des nuages bas et moyens (%), pour le ciel voilé ; absentes de certains modèles. */
  nuagesHauts?: (number | null)[];
  nuagesBasMoyens?: (number | null)[];
}

const FORMAT_PARIS = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Paris',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  hourCycle: 'h23',
});

/** Date locale (Paris) et heure d'un instant UTC. */
const CACHE_DATE_HEURE = new Map<string, { date: string; heure: number }>();
function dateHeureParis(iso: string): { date: string; heure: number } {
  // Tous les départements partagent la même grille d'instants : sans cache, la page des 16 jours refait des milliers de conversions.
  const connu = CACHE_DATE_HEURE.get(iso);
  if (connu) return connu;
  const p = Object.fromEntries(FORMAT_PARIS.formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  const resultat = { date: `${p.year}-${p.month}-${p.day}`, heure: Number(p.hour) };
  if (CACHE_DATE_HEURE.size > 5000) CACHE_DATE_HEURE.clear();
  CACHE_DATE_HEURE.set(iso, resultat);
  return resultat;
}

const nombres = (valeurs: (number | null | undefined)[]): number[] => valeurs.filter((v): v is number => typeof v === 'number');
const maximum = (v: (number | null | undefined)[]) => {
  const n = nombres(v);
  return n.length ? Math.max(...n) : null;
};
const minimum = (v: (number | null | undefined)[]) => {
  const n = nombres(v);
  return n.length ? Math.min(...n) : null;
};
const moyenne = (v: (number | null | undefined)[]) => {
  const n = nombres(v);
  return n.length ? n.reduce((a, b) => a + b, 0) / n.length : null;
};
const somme = (v: (number | null | undefined)[]) => {
  const n = nombres(v);
  return n.length ? n.reduce((a, b) => a + b, 0) : null;
};
const arrondi = (v: number | null, decimales = 0): number | null => {
  if (v == null) return null;
  const f = 10 ** decimales;
  return Math.round(v * f) / f;
};

/** Cumul minimal (mm) sur la période pour afficher un orage. */
const SEUIL_PLUIE_ORAGE = 0.5;

/**
 * Code météo (style WMO, repris par les pictos) d'une période : orage possible → 95, neige → 73, brouillard → 45.
 * Sans phénomène particulier, null : le picto se déduit alors de la nébulosité et des précipitations.
 */
function codePeriode(serie: Serie, indices: number[]): number | null {
  // L'indicateur d'orage (diagnostic de convection) est trop généreux : sans précipitations prévues, on ne le retient pas.
  const pluie = somme(indices.map((i) => serie.pluie[i])) ?? 0;
  if (pluie >= SEUIL_PLUIE_ORAGE && indices.some((i) => (serie.orage[i] ?? 0) >= 3)) return 95;
  if (indices.some((i) => (serie.neige[i] ?? 0) > 0)) return 73;
  const vis = nombres(indices.map((i) => serie.visibilite[i]));
  if (vis.length && Math.min(...vis) < 1) return 45;
  return null;
}

/** Seuils du ciel voilé : nuages hauts (cirrus, cirrostratus) en moyenne, et au plus ce peu de nuages bas et moyens. */
const VOILE_HAUTS_MIN = 50;
const VOILE_BAS_MOYENS_MAX = 30;

/** Ciel voilé sur la période : beaucoup de nuages hauts, peu de nuages bas et moyens (le soleil passe à travers le voile). */
function voilePeriode(serie: Serie, indices: number[]): boolean {
  if (!serie.nuagesHauts || !serie.nuagesBasMoyens) return false;
  const hauts = moyenne(indices.map((i) => serie.nuagesHauts![i]));
  const bas = moyenne(indices.map((i) => serie.nuagesBasMoyens![i]));
  return hauts != null && bas != null && hauts >= VOILE_HAUTS_MIN && bas <= VOILE_BAS_MOYENS_MAX;
}

/** Indice de l'échéance de la rafale maximale parmi `indices` (-1 si aucune rafale connue). */
function indiceRafaleMax(serie: Serie, indices: number[]): number {
  let meilleur = -1;
  for (const i of indices) {
    const r = serie.rafale[i];
    if (typeof r === 'number' && (meilleur < 0 || r > (serie.rafale[meilleur] as number))) meilleur = i;
  }
  return meilleur;
}

/** Direction du vent à l'échéance de la rafale maximale parmi `indices`. */
function directionRafaleMax(serie: Serie, indices: number[]): number | null {
  const i = indiceRafaleMax(serie, indices);
  const d = i >= 0 ? serie.direction[i] : null;
  return typeof d === 'number' ? Math.round(d) : null;
}

/** Vent moyen (km/h) à l'échéance de la rafale maximale parmi `indices`. */
function ventRafaleMax(serie: Serie, indices: number[]): number | null {
  const i = indiceRafaleMax(serie, indices);
  const v = i >= 0 ? serie.vent[i] : null;
  return typeof v === 'number' ? Math.round(v) : null;
}

/** Instant (ms) de minuit, heure de Paris, au début de la date locale `dateISO`. */
function minuitParis(dateISO: string): number {
  const minuitUTC = Date.parse(`${dateISO}T00:00:00Z`);
  // Paris est à UTC+1 ou UTC+2 : on garde le décalage pour lequel il est bien 0 h à Paris.
  const decalage = [1, 2].find((h) => dateHeureParis(new Date(minuitUTC - h * 3600_000).toISOString()).heure === 0) ?? 1;
  return minuitUTC - decalage * 3600_000;
}

/** Pluie (mm) entre deux instants (ms), si la série couvre assez de la période ; `derniere` : dernière échéance comptée. */
function cumulEntre(serie: Serie, debut: number, fin: number, champ: 'pluie' | 'neige' = 'pluie'): { valeur: number | null; derniere: number | null } {
  const indices = serie.t.map((t, i) => ({ t: Date.parse(t), i })).filter(({ t, i }) => t > debut && t <= fin && serie[champ][i] != null);
  if (!indices.length) return { valeur: null, derniere: null };
  const derniere = indices[indices.length - 1].t;
  return {
    valeur: (derniere - debut) / (fin - debut) >= COUVERTURE_MIN_CUMUL ? arrondi(somme(indices.map(({ i }) => serie[champ][i])), 1) : null,
    derniere,
  };
}

/** Rafale la plus forte entre deux instants (ms) et sa direction, si la série couvre assez de la période. */
function rafaleEntre(serie: Serie, debut: number, fin: number): { valeur: number | null; direction: number | null } {
  const indices = serie.t.map((t, i) => ({ t: Date.parse(t), i })).filter(({ t }) => t > debut && t <= fin);
  const derniere = indices.length ? indices[indices.length - 1].t : null;
  if (derniere == null || (derniere - debut) / (fin - debut) < COUVERTURE_MIN_CUMUL) return { valeur: null, direction: null };
  const i = indiceRafaleMax(serie, indices.map((x) => x.i));
  return { valeur: i >= 0 ? arrondi(serie.rafale[i]) : null, direction: directionRafaleMax(serie, indices.map((x) => x.i)) };
}

/** Pluie des points de grille d'un département : mêmes échéances `t` pour tous, une série de cumuls (mm par échéance) par point. */
export interface PluiePoints {
  t: string[];
  pluie: (number | null)[][];
  /** Altitude (m) du point de grille de chaque série de `pluie`, dans le même ordre. */
  altitudes?: number[];
}

export type PluiesMaximales = Pick<PointCarte, 'pluieJourneeMax' | 'pluie24hMax' | 'pluie36hMax' | 'pluiePeriodeMax' | 'pluie3jMax' | 'pluie5jMax' | 'pluie10jMax' | 'pluie16jMax' | 'pluieRun' | 'pluieMinuitMax'>;

/** Prochain minuit à Paris après l'instant `ms` (fin du jour en cours). */
function minuitSuivantParis(ms: number): number {
  return minuitParis(ajouterJours(dateHeureParis(new Date(ms).toISOString()).date, 1));
}

/**
 * Pluie de la commune la plus arrosée d'un département (carte de France par département), pour chaque fenêtre des cartes de
 * pluie. Mêmes fenêtres et même couverture minimale que pour la ville du département (cumulEntre) ; le jour est la vraie journée
 * de 24 h : l'échéance de 0 h est la pluie de l'heure qui précède, elle compte pour le jour qui finit. `maintenant` : instant de
 * départ des fenêtres glissantes (24 h, 36 h, jusqu'à la fin du run). `altitudeMax` (m) : seules les communes dont le point de grille est
 * à cette altitude ou en dessous comptent (0 = toutes, hautes vallées et crêtes comprises) ; si aucune n'est assez basse, la plus basse.
 */
export function pluiesMaximales(p: PluiePoints, dateISO: string, finPeriode?: string, maintenant = Date.now(), altitudeMax = 0): Partial<PluiesMaximales> {
  let series = p.pluie;
  const altitudes = p.altitudes;
  if (altitudeMax > 0 && altitudes && altitudes.length === p.pluie.length && p.pluie.length > 0) {
    const basses = p.pluie.filter((_, i) => altitudes[i] <= altitudeMax);
    series = basses.length ? basses : [p.pluie[altitudes.indexOf(Math.min(...altitudes))]];
  }
  const ms = p.t.map((t) => Date.parse(t));
  const echeances = ms.filter((m) => Number.isFinite(m));
  const finRun = echeances.length ? Math.max(...echeances) : null;
  const debut = minuitParis(dateISO);
  const heure = 3_600_000;
  const jour = 86_400_000;
  const fenetres: [keyof PluiesMaximales, number, number][] = [
    ['pluieJourneeMax', debut, minuitParis(ajouterJours(dateISO, 1))],
    ['pluie24hMax', maintenant, maintenant + 24 * heure],
    ['pluie36hMax', maintenant, maintenant + 36 * heure],
    ['pluieMinuitMax', maintenant, minuitSuivantParis(maintenant)],
    ['pluie3jMax', debut, debut + 3 * jour],
    ['pluie5jMax', debut, debut + 5 * jour],
    ['pluie10jMax', debut, debut + 10 * jour],
    ['pluie16jMax', debut, debut + 16 * jour],
  ];
  if (finPeriode) fenetres.push(['pluiePeriodeMax', debut, minuitParis(ajouterJours(finPeriode, 1))]);
  if (finRun != null && finRun > maintenant) fenetres.push(['pluieRun', maintenant, finRun]);
  const resultat: Partial<PluiesMaximales> = {};
  for (const [cle, deb, fin] of fenetres) {
    // Échéances de la fenêtre : début exclu, fin comprise.
    let premiere = -1;
    let derniere = -1;
    for (let i = 0; i < ms.length; i++) {
      if (ms[i] > deb && ms[i] <= fin) {
        if (premiere < 0) premiere = i;
        derniere = i;
      }
    }
    // Période : jusqu'à la fin du modèle pour une série à courte échéance (voir finEffectivePeriode).
    const finFenetre = cle === 'pluiePeriodeMax' && premiere >= 0 ? finEffectivePeriode(ms[0], ms[ms.length - 1], ms[derniere], fin) : fin;
    let meilleur: number | null = null;
    if (premiere >= 0) {
      for (const serie of series) {
        let somme = 0;
        let derniereValeur = -1;
        for (let i = premiere; i <= derniere; i++) {
          const v = serie[i];
          if (typeof v === 'number') {
            somme += v;
            derniereValeur = ms[i];
          }
        }
        if (derniereValeur >= 0 && (derniereValeur - deb) / (finFenetre - deb) >= COUVERTURE_MIN_CUMUL && (meilleur == null || somme > meilleur)) meilleur = somme;
      }
    }
    resultat[cle] = meilleur == null ? null : arrondi(meilleur, 1);
  }
  return resultat;
}

/** Valeur extrême (maximum ou minimum) d'un champ de la série entre deux instants (ms), si la série couvre assez de la période. */
function extremeEntre(serie: Serie, debut: number, fin: number, champ: 'temp' | 'rafale' | 'orage', sens: 'max' | 'min'): number | null {
  const indices = serie.t.map((t, i) => ({ t: Date.parse(t), i })).filter(({ t, i }) => t > debut && t <= fin && serie[champ][i] != null);
  if (!indices.length) return null;
  if ((indices[indices.length - 1].t - debut) / (fin - debut) < COUVERTURE_MIN_CUMUL) return null;
  const valeurs = indices.map(({ i }) => serie[champ][i] as number);
  return arrondi(sens === 'max' ? Math.max(...valeurs) : Math.min(...valeurs), 1);
}

/** Rafale la plus forte (km/h) et sa direction de maintenant à la fin du run, pour une série brute (carte de France : maximum du département). */
export function rafaleJusquaFinDuRun(brute: Serie): { valeur: number | null; direction: number | null } {
  const serie: Serie = { ...brute, rafale: brute.rafale.map((v) => (v != null && ventPlausible(v) ? v : null)) };
  const echeances = serie.t.map((t) => Date.parse(t)).filter((t) => Number.isFinite(t));
  const finRun = echeances.length ? Math.max(...echeances) : null;
  const maintenant = Date.now();
  return finRun != null && finRun > maintenant ? rafaleEntre(serie, maintenant, finRun) : { valeur: null, direction: null };
}

/** Pluie cumulée (mm) de maintenant à la fin du run, pour une série brute (carte de France : maximum du département). */
export function pluieJusquaFinDuRun(serie: Serie): number | null {
  const echeances = serie.t.map((t) => Date.parse(t)).filter((t) => Number.isFinite(t));
  const finRun = echeances.length ? Math.max(...echeances) : null;
  const maintenant = Date.now();
  return finRun != null && finRun > maintenant ? cumulEntre(serie, maintenant, finRun).valeur : null;
}

/** Rafale la plus forte (km/h) et sa direction de maintenant à minuit (Paris), pour une série brute (carte de France : maximum du département). */
export function rafaleJusquaMinuit(brute: Serie): { valeur: number | null; direction: number | null } {
  const serie: Serie = { ...brute, rafale: brute.rafale.map((v) => (v != null && ventPlausible(v) ? v : null)) };
  const maintenant = Date.now();
  return rafaleEntre(serie, maintenant, minuitSuivantParis(maintenant));
}

/** Pluie cumulée (mm) de maintenant à minuit (Paris), pour une série brute (carte de France : maximum du département). */
export function pluieJusquaMinuit(serie: Serie): number | null {
  const maintenant = Date.now();
  return cumulEntre(serie, maintenant, minuitSuivantParis(maintenant)).valeur;
}

/** Cumuls de pluie et rafales les plus fortes sur 3, 5, 10 et 16 jours à partir de minuit (Paris) de `dateISO`. */
function cumulsPluie(
  serie: Serie,
  dateISO: string
): Pick<
  PointCarte,
  | 'pluie3j' | 'pluie5j' | 'pluie10j' | 'pluie16j' | 'pluie24h' | 'pluie36h' | 'neige36h' | 'rafale24h' | 'maxi24h' | 'mini24h' | 'orage24h' | 'neige24h' | 'finPrevision'
  | 'pluieRun' | 'rafaleRun' | 'directionRafaleRun' | 'debutRun' | 'finRun' | 'pluieMinuit' | 'rafaleMinuit' | 'directionRafaleMinuit'
  | 'rafale3j' | 'rafale5j' | 'rafale10j' | 'rafale16j' | 'directionRafale3j' | 'directionRafale5j' | 'directionRafale10j' | 'directionRafale16j'
> {
  const debut = minuitParis(dateISO);
  // Fenêtres glissantes depuis l'instant présent : pluie des 24 et 36 prochaines heures.
  const maintenant = Date.now();
  const c24 = cumulEntre(serie, maintenant, maintenant + 24 * 3_600_000);
  const c36 = cumulEntre(serie, maintenant, maintenant + 36 * 3_600_000);
  const n36 = cumulEntre(serie, maintenant, maintenant + 36 * 3_600_000, 'neige');
  // Jusqu'à la fin du run : de maintenant (création de la carte) à la dernière échéance de la série (AROME 48 h, Harmonie 60 h…).
  const echeances = serie.t.map((t) => Date.parse(t)).filter((t) => Number.isFinite(t));
  const finRun = echeances.length ? Math.max(...echeances) : null;
  const debutRun = finRun != null && finRun > maintenant ? maintenant : null;
  const cRun = debutRun != null && finRun != null ? cumulEntre(serie, debutRun, finRun) : { valeur: null, derniere: null };
  const rRun = debutRun != null && finRun != null ? rafaleEntre(serie, debutRun, finRun) : { valeur: null, direction: null };
  // À partir de maintenant, jusqu'à minuit (fin du jour en cours).
  const minuit = minuitSuivantParis(maintenant);
  const cMinuit = cumulEntre(serie, maintenant, minuit);
  const rMinuit = rafaleEntre(serie, maintenant, minuit);
  const [c3, c5, c10, c16] = DUREES_CUMUL.map((jours) => cumulEntre(serie, debut, debut + jours * 86_400_000));
  const [r3, r5, r10, r16] = DUREES_CUMUL.map((jours) => rafaleEntre(serie, debut, debut + jours * 86_400_000));
  return {
    pluie24h: c24.valeur,
    pluie36h: c36.valeur,
    neige36h: n36.valeur,
    rafale24h: extremeEntre(serie, maintenant, maintenant + 24 * 3_600_000, 'rafale', 'max'),
    maxi24h: extremeEntre(serie, maintenant, maintenant + 24 * 3_600_000, 'temp', 'max'),
    mini24h: extremeEntre(serie, maintenant, maintenant + 24 * 3_600_000, 'temp', 'min'),
    orage24h: extremeEntre(serie, maintenant, maintenant + 24 * 3_600_000, 'orage', 'max'),
    neige24h: cumulEntre(serie, maintenant, maintenant + 24 * 3_600_000, 'neige').valeur,
    pluieRun: cRun.valeur,
    rafaleRun: rRun.valeur,
    directionRafaleRun: rRun.direction,
    debutRun: debutRun != null ? new Date(debutRun).toISOString() : null,
    finRun: finRun != null ? new Date(finRun).toISOString() : null,
    pluieMinuit: cMinuit.valeur,
    rafaleMinuit: rMinuit.valeur,
    directionRafaleMinuit: rMinuit.direction,
    pluie3j: c3.valeur,
    pluie5j: c5.valeur,
    pluie10j: c10.valeur,
    pluie16j: c16.valeur,
    rafale3j: r3.valeur,
    rafale5j: r5.valeur,
    rafale10j: r10.valeur,
    rafale16j: r16.valeur,
    directionRafale3j: r3.direction,
    directionRafale5j: r5.direction,
    directionRafale10j: r10.direction,
    directionRafale16j: r16.direction,
    finPrevision: c16.derniere != null ? new Date(c16.derniere).toISOString() : null,
  };
}

/**
 * Valeurs sur une période choisie, de minuit (Paris) de `dateISO` à minuit après `finISO` (jour de fin compris) : cumuls de
 * pluie et de neige, rafale la plus forte, maximale la plus haute et minimale la plus basse. Comme les cumuls, chaque valeur
 * n'est donnée que si la série couvre au moins 85 % de la période.
 */
function valeursSurPeriode(
  serie: Serie,
  dateISO: string,
  finISO: string
): Pick<PointCarte, 'pluiePeriode' | 'neigePeriode' | 'rafalePeriode' | 'directionRafalePeriode' | 'maxiPeriode' | 'miniPeriode' | 'finPeriode'> {
  const debut = minuitParis(dateISO);
  const fin = minuitParis(ajouterJours(finISO, 1));
  const indices = serie.t.map((t, i) => ({ t: Date.parse(t), i })).filter(({ t }) => t > debut && t <= fin);
  const derniere = indices.length ? indices[indices.length - 1].t : null;
  // Jusqu'à la fin du modèle : une série à courte échéance (AROME…) ne couvre qu'en partie la dernière journée de la période.
  const echeances = serie.t.map((t) => Date.parse(t));
  const finEff = finEffectivePeriode(echeances[0], echeances[echeances.length - 1], derniere, fin);
  const couvert = derniere != null && (derniere - debut) / (finEff - debut) >= COUVERTURE_MIN_CUMUL;
  // À longue échéance, les pas de 6 h tombent à 1, 7, 13 et 19 h en hiver.
  // Pour les extrêmes, tolérer le dernier intervalle d’échantillonnage avant minuit.
  // Les cumuls conservent leur contrôle de couverture propre.
  const pasFinal = indices.length >= 2 ? indices[indices.length - 1].t - indices[indices.length - 2].t : 0;
  const couvertTemperature = couvert || (derniere != null && pasFinal > 0 && finEff - derniere <= Math.min(pasFinal, 6 * 3600_000));
  const de = (champ: (number | null)[]) => indices.map(({ i }) => champ[i]);
  const rafale = indiceRafaleMax(serie, indices.map(({ i }) => i));
  return {
    pluiePeriode: cumulEntre(serie, debut, finEff).valeur,
    neigePeriode: couvert ? arrondi(somme(de(serie.neige)), 1) : null,
    rafalePeriode: couvert && rafale >= 0 ? arrondi(serie.rafale[rafale]) : null,
    directionRafalePeriode: couvert ? directionRafaleMax(serie, indices.map(({ i }) => i)) : null,
    maxiPeriode: couvertTemperature ? arrondi(maximum(de(serie.temp)), 1) : null,
    miniPeriode: couvertTemperature ? arrondi(minimum(de(serie.temp)), 1) : null,
    finPeriode: derniere != null ? new Date(derniere).toISOString() : null,
  };
}

/**
 * Point de la carte pour un jour (date locale, Paris) : le matin va de 6 h à 12 h (température : celle de 8 h), l’après-midi de 12 h à 18 h (température : maximum de 13 h à 18 h), la journée de 7 h à 20 h pour le
 * ciel. Le minimum de la nuit n’est donné que si la série couvre le début de la journée (avant 7 h).
 */
export function pointDepuisSerie(code: string, nom: string, brute: Serie, dateISO: string, finPeriode?: string): PointCarte {
  // Températures hors de -25 à 47°C et vents au-delà de 250 km/h : erreurs du modèle, jamais affichées.
  const serie: Serie = {
    ...brute,
    temp: brute.temp.map((v) => (v != null && temperaturePlausible(v) ? v : null)),
    rafale: brute.rafale.map((v) => (v != null && ventPlausible(v) ? v : null)),
    vent: brute.vent.map((v) => (v != null && ventPlausible(v) ? v : null)),
  };
  const locaux = serie.t.map(dateHeureParis);
  const jour = locaux.map((l, i) => ({ ...l, i })).filter((l) => l.date === dateISO);
  const matin = jour.filter((l) => l.heure >= 6 && l.heure <= 11).map((l) => l.i);
  // Température du matin : celle de 8 h (ou de l'heure la plus proche entre 6 h et 9 h), pas le maximum de la matinée,
  // qui donnait la valeur de 11 h, presque celle de l'après-midi (18° à Perpignan un matin à 9°). Sans heure du petit matin
  // dans la série (prévision du jour lancée après 9 h), pas de valeur plutôt qu'une valeur de fin de matinée.
  const debutMatin = jour.filter((l) => l.heure >= 6 && l.heure <= 9 && serie.temp[l.i] != null).sort((a, b) => Math.abs(a.heure - 8) - Math.abs(b.heure - 8) || a.heure - b.heure);
  const apresMidi = jour.filter((l) => l.heure >= 13 && l.heure <= 18).map((l) => l.i);
  // Après-midi : 13 h à 18 h (heure de Paris), maximum pour la température.
  const chaleurApresMidi = apresMidi;
  // Pictos des vidéos : le temps entre 14 h et 18 h.
  const creneauVideo = jour.filter((l) => l.heure >= 14 && l.heure <= 18).map((l) => l.i);
  const ciel = jour.filter((l) => l.heure >= 7 && l.heure <= 20).map((l) => l.i);
  // Soirée : 18 h à 22 h (température de 21 h). Nuit : de 22 h à 6 h le lendemain matin.
  const soiree = jour.filter((l) => l.heure >= 18 && l.heure <= 21).map((l) => l.i);
  const lendemain = ajouterJours(dateISO, 1);
  const nuit = locaux.map((l, i) => ({ ...l, i })).filter((l) => (l.date === dateISO && l.heure >= 22) || (l.date === lendemain && l.heure <= 5)).map((l) => l.i);
  // Vidéo « après-midi + nuit » : de 14 h (début du créneau des pictos) au lendemain 6 h.
  const apresMidiNuit = locaux.map((l, i) => ({ ...l, i })).filter((l) => (l.date === dateISO && l.heure >= 14) || (l.date === lendemain && l.heure <= 5)).map((l) => l.i);
  const soiree21 = jour.filter((l) => l.heure >= 19 && l.heure <= 22 && serie.temp[l.i] != null).sort((a, b) => Math.abs(a.heure - 21) - Math.abs(b.heure - 21) || a.heure - b.heure);
  const toute = jour.map((l) => l.i);
  // Heure de la première échéance qui atteint la valeur la plus haute (`sens` 1) ou la plus basse (-1) parmi `indices`.
  const heureExtreme = (champ: (number | null)[], indices: number[], sens: 1 | -1): number | null => {
    let k = -1;
    for (const i of indices) if (champ[i] != null && (k < 0 || (champ[i] as number) * sens > (champ[k] as number) * sens)) k = i;
    return k < 0 ? null : locaux[k].heure;
  };
  const debutCouvert = jour.length ? Math.min(...jour.map((l) => l.heure)) <= 7 : false;

  return {
    code,
    nom,
    mini: debutCouvert ? arrondi(minimum(toute.map((i) => serie.temp[i])), 1) : null,
    maxi: arrondi(maximum(toute.map((i) => serie.temp[i])), 1),
    tempMatin: debutMatin.length ? arrondi(serie.temp[debutMatin[0].i], 1) : null,
    rafaleMatin: arrondi(maximum(matin.map((i) => serie.rafale[i]))),
    directionRafaleMatin: directionRafaleMax(serie, matin),
    codeMatin: codePeriode(serie, matin),
    nuagesMatin: arrondi(moyenne(matin.map((i) => serie.nuages[i]))),
    pluieMatin: arrondi(somme(matin.map((i) => serie.pluie[i])), 1),
    tempApresMidi: arrondi(maximum(chaleurApresMidi.map((i) => serie.temp[i])), 1),
    rafaleApresMidi: arrondi(maximum(apresMidi.map((i) => serie.rafale[i]))),
    rafaleJournee: arrondi(maximum(toute.map((i) => serie.rafale[i]))),
    directionRafaleApresMidi: directionRafaleMax(serie, apresMidi),
    directionRafaleJournee: directionRafaleMax(serie, toute),
    ventMatin: ventRafaleMax(serie, matin),
    ventApresMidi: ventRafaleMax(serie, apresMidi),
    ventJournee: ventRafaleMax(serie, toute),
    codeApresMidi: codePeriode(serie, apresMidi),
    codeJournee: codePeriode(serie, ciel),
    nuagesApresMidi: arrondi(moyenne(apresMidi.map((i) => serie.nuages[i]))),
    pluieApresMidi: arrondi(somme(apresMidi.map((i) => serie.pluie[i])), 1),
    nuagesJournee: arrondi(moyenne(ciel.map((i) => serie.nuages[i]))),
    pluieJournee: arrondi(somme(toute.map((i) => serie.pluie[i])), 1),
    heuresJournee: {
      tx: heureExtreme(serie.temp, toute, 1),
      tn: debutCouvert ? heureExtreme(serie.temp, toute, -1) : null,
      tap: heureExtreme(serie.temp, chaleurApresMidi, 1),
      rafale: heureExtreme(serie.rafale, toute, 1),
    },
    pluieDes5h: arrondi(somme(jour.filter((l) => l.heure >= 5).map((l) => serie.pluie[l.i])), 1),
    neigeJournee: arrondi(somme(toute.map((i) => serie.neige[i])), 1),
    // Comme pour les pictos : sans précipitations, l'indicateur d'orage (convection) n'est pas retenu.
    orageJournee: (somme(toute.map((i) => serie.pluie[i])) ?? 0) >= SEUIL_PLUIE_ORAGE ? maximum(toute.map((i) => serie.orage[i])) ?? 0 : 0,
    ventMaxJournee: arrondi(maximum(toute.map((i) => serie.vent[i]))),
    visibiliteMin: arrondi(minimum(toute.map((i) => serie.visibilite[i])), 1),
    ressentiMin: minimum(toute.map((i) => ressenti(serie.temp[i], serie.vent[i]))),
    ...cumulsPluie(serie, dateISO),
    ...(finPeriode ? valeursSurPeriode(serie, dateISO, finPeriode) : {}),
    voileMatin: voilePeriode(serie, matin),
    voileApresMidi: voilePeriode(serie, apresMidi),
    codeVideo: codePeriode(serie, creneauVideo),
    nuagesVideo: arrondi(moyenne(creneauVideo.map((i) => serie.nuages[i]))),
    pluieVideo: arrondi(somme(creneauVideo.map((i) => serie.pluie[i])), 1),
    voileVideo: voilePeriode(serie, creneauVideo),
    voileJournee: voilePeriode(serie, ciel),
    tempSoiree: soiree21.length ? arrondi(serie.temp[soiree21[0].i], 1) : null,
    rafaleSoiree: arrondi(maximum(soiree.map((i) => serie.rafale[i]))),
    directionRafaleSoiree: directionRafaleMax(serie, soiree),
    ventSoiree: ventRafaleMax(serie, soiree),
    codeSoiree: codePeriode(serie, soiree),
    nuagesSoiree: arrondi(moyenne(soiree.map((i) => serie.nuages[i]))),
    pluieSoiree: arrondi(somme(soiree.map((i) => serie.pluie[i])), 1),
    voileSoiree: voilePeriode(serie, soiree),
    tempNuit: nuit.length >= 4 ? arrondi(minimum(nuit.map((i) => serie.temp[i])), 1) : null,
    rafaleNuit: arrondi(maximum(nuit.map((i) => serie.rafale[i]))),
    directionRafaleNuit: directionRafaleMax(serie, nuit),
    ventNuit: ventRafaleMax(serie, nuit),
    codeNuit: codePeriode(serie, nuit),
    nuagesNuit: arrondi(moyenne(nuit.map((i) => serie.nuages[i]))),
    pluieNuit: arrondi(somme(nuit.map((i) => serie.pluie[i])), 1),
    voileNuit: voilePeriode(serie, nuit),
    pluieApresMidiNuit: arrondi(somme(apresMidiNuit.map((i) => serie.pluie[i])), 1),
    rafaleApresMidiNuit: arrondi(maximum(apresMidiNuit.map((i) => serie.rafale[i]))),
  };
}

/** Vent autour d'une ville : à chaque échéance du modèle, la rafale (entre celle de la ville et la plus forte des points voisins) et sa direction. */
export interface VentProche {
  t: string[];
  rafale: (number | null)[];
  direction: (number | null)[];
}

/** Rafale la plus forte d'un jour entre 8 h et 18 h (heure de Paris), avec sa direction ; null sans échéance dans ce créneau. */
export function rafaleDeJour(vent: VentProche, dateISO: string): { rafale: number | null; direction: number | null } {
  let k = -1;
  vent.t.forEach((t, i) => {
    const v = vent.rafale[i];
    if (v == null || !ventPlausible(v) || (k >= 0 && v <= vent.rafale[k]!)) return;
    const l = dateHeureParis(t);
    if (l.date === dateISO && l.heure >= 8 && l.heure <= 18) k = i;
  });
  return k < 0 ? { rafale: null, direction: null } : { rafale: Math.round(vent.rafale[k]!), direction: vent.direction[k] };
}

/** Date du jour à Paris, au format YYYY-MM-DD. */
export function aujourdhuiParis(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

/** Ajoute `jours` à une date ISO (calcul en UTC, sans décalage d'heure d'été). */
export function ajouterJours(dateISO: string, jours: number): string {
  const d = new Date(`${dateISO}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + jours);
  return d.toISOString().slice(0, 10);
}
