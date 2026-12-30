/**
 * « Dossier complet » d'Une carte au choix : choix des modèles comparés, couverture réelle de la période et phrases de la planche
 * « Ce qu'il faut retenir ». Toutes les phrases sont tirées des valeurs des cartes : rien n'est écrit sans donnée.
 */
import { CADRES, PALIERS_JET, VILLES_EUROPE, centresAction, jetEn, pressionEn, versLonLat, type GrilleEurope } from './isobares';
import { ajouterJours, modeleDisponible, ECHEANCE_PERIODE_MAX, type ModeleSource } from './previsions-modeles';

/** Nombre de modèles sur la carte de comparaison. */
export const NOMBRE_COMPARES = 5;

/** Modèles comparables, du plus utile au moins utile : des familles différentes d'abord, les variantes d'un même modèle ensuite. */
const ORDRE_COMPARAISON: ModeleSource[] = ['arome', 'harmonie2km', 'harmonie', 'arpege', 'cep', 'gfs', 'icon', 'ukmo', 'wrf', 'iconeu', 'aifs', 'aromeifs', 'arpege025', 'iconch2', 'iconch1'];

const joursEntre = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);

/** Modèles qui ont des données jusqu'au dernier jour de la période, pour la zone (`dep` : département seul, sinon null). */
export function modelesDeLaPeriode(aujourdhui: string, fin: string, dep: string | null): ModeleSource[] {
  const n = joursEntre(aujourdhui, fin);
  return ORDRE_COMPARAISON.filter((m) => modeleDisponible(m, dep) && ECHEANCE_PERIODE_MAX[m] >= n);
}

/**
 * Modèles cochés d'office : ceux qui couvrent toute la période avant ceux qui s'arrêtent le dernier jour (AROME et Harmonie à J+2).
 * `sansDonnee` : modèles qui n'ont rien répondu, remplacés par les suivants.
 */
export function modelesParDefaut(aujourdhui: string, fin: string, dep: string | null, sansDonnee: ModeleSource[] = []): ModeleSource[] {
  const n = joursEntre(aujourdhui, fin);
  const courts: ModeleSource[] = ['arome', 'aromeifs', 'harmonie', 'harmonie2km'];
  const liste = modelesDeLaPeriode(aujourdhui, fin, dep)
    .filter((m) => !sansDonnee.includes(m))
    // Deux versions d'un même modèle ne font pas deux avis : Harmonie 2 km remplace Harmonie 5,5 km là où il est publié.
    .filter((m, _, tous) => !(m === 'harmonie' && tous.includes('harmonie2km')) && m !== 'arpege025' && m !== 'aromeifs' && m !== 'iconch1');
  const complets = n >= 2 ? liste.filter((m) => !courts.includes(m)) : liste;
  return [...complets, ...liste.filter((m) => !complets.includes(m))].slice(0, NOMBRE_COMPARES);
}

/** Heure de Paris (0 à 23) et date d'un instant. */
export function instantParis(iso: string): { date: string; heure: number } {
  const d = new Date(iso);
  return {
    date: new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d),
    heure: Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hour: '2-digit', hourCycle: 'h23' }).format(d)),
  };
}

/**
 * Fin réelle des données d'un modèle quand il ne va pas au bout de la période, sinon null. Les modèles au pas de 6 h ont leur dernière
 * valeur vers 19h : c'est une journée complète.
 */
export function finIncomplete(fins: (string | null | undefined)[], finPeriode: string): { date: string; heure: number } | null {
  const connues = fins.filter((f): f is string => !!f).sort();
  if (connues.length === 0) return null;
  const f = instantParis(connues[0]);
  return f.date < finPeriode || (f.date === finPeriode && f.heure < 18) ? f : null;
}

const minuscules = (dateISO: string, options: Intl.DateTimeFormatOptions) => {
  const t = new Date(`${dateISO}T12:00:00Z`).toLocaleDateString('fr-FR', { ...options, timeZone: 'UTC' });
  return dateISO.endsWith('-01') ? t.replace(/\b1 /, '1er ') : t;
};
/** « mardi 15 décembre » */
export const jourEcrit = (d: string) => minuscules(d, { weekday: 'long', day: 'numeric', month: 'long' });
/** « du mardi 15 au jeudi 17 décembre », « mardi 15 décembre » pour un seul jour. */
export function periodeEcrite(debut: string, fin: string): string {
  if (debut === fin) return jourEcrit(debut);
  const memeMois = debut.slice(0, 7) === fin.slice(0, 7);
  return `du ${memeMois ? minuscules(debut, { weekday: 'long', day: 'numeric' }).replace(/ 1$/, ' 1er') : jourEcrit(debut)} au ${jourEcrit(fin)}`;
}

/** Prévisions : pluie au-delà de 20 mm et vent arrondis de 5 en 5, comme sur les cartes ; températures à l'entier. */
export const arrondiCarte = (v: number, unite: string) => (unite === 'km/h' || (unite === 'mm' && v > 20) ? Math.round(v / 5) * 5 : Math.round(v));

const distanceKm = (lat1: number, lon1: number, lat2: number, lon2: number) => {
  const r = Math.PI / 180;
  const a = Math.sin(((lat2 - lat1) * r) / 2) ** 2 + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(((lon2 - lon1) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(a));
};

/** Endroit d'Europe en toutes lettres : la grande ville à moins de 350 km, sinon une grande région (« vers » : sans fausse précision). */
export function lieuEurope(lat: number, lon: number): string {
  let proche: { nom: string; d: number } | null = null;
  for (const [nom, la, lo] of VILLES_EUROPE) {
    const d = distanceKm(lat, lon, la, lo);
    if (!proche || d < proche.d) proche = { nom, d };
  }
  if (proche && proche.d <= 350) return `près ${/^[AEÉIOUH]/.test(proche.nom) ? 'd’' : 'de '}${proche.nom}`;
  if (lon < -8) {
    if (lat >= 58) return lon < -25 ? 'au sud du Groenland' : 'au sud de l’Islande';
    if (lat >= 50) return lon < -20 ? 'sur l’Atlantique nord' : 'à l’ouest de l’Irlande';
    if (lat >= 43) return 'sur l’Atlantique, au large de la France et de l’Espagne';
    return lon < -20 ? 'près des Açores' : 'au large du Portugal et du Maroc';
  }
  if (lat >= 57) return lon < 3 ? 'au nord de l’Écosse' : lon < 32 ? 'vers la Scandinavie' : 'vers le nord de la Russie';
  if (lon < 9 && lat >= 53) return 'vers la mer du Nord';
  if (lat < 34 && lon < 22) return 'vers l’Afrique du Nord';
  if (lat < 41) return lon < 12 ? 'vers la Méditerranée occidentale' : lon < 22 ? 'vers la Méditerranée centrale' : 'vers la Méditerranée orientale';
  return lon < 22 ? 'vers l’Europe centrale' : lat < 47 ? 'vers la mer Noire' : 'vers l’est de l’Europe';
}

export interface PointTexte {
  lieu: string;
  valeur: number;
}

export interface CentreEurope {
  hpa: number;
  lieu: string;
  /** Pression extrême au bord de la carte : le centre est hors du cadre, on ne parle pas de « dépression à … ». */
  bord?: boolean;
}

export interface SituationEurope {
  /** Pression (hPa) au centre de la zone. */
  pression: number | null;
  anticyclone: CentreEurope | null;
  depression: CentreEurope | null;
}

/** Centres d'action principaux et pression sur la zone. */
export function situationEurope(g: GrilleEurope, zone: { lat: number; lon: number }): SituationEurope {
  const cadre = CADRES.cep;
  const centres = centresAction(g, cadre).map((c) => ({ ...c, ...versLonLat(cadre, c.x, c.y) }));
  const premier = (type: 'A' | 'D') => {
    const c = centres.filter((x) => x.type === type).sort((a, b) => (type === 'A' ? b.hpa - a.hpa : a.hpa - b.hpa))[0];
    // Basses pressions nettement plus creuses que la dépression trouvée : leur centre est hors de la carte. Pour les hautes pressions,
    // l'anticyclone visible sur la carte est cité en premier ; la valeur du bord ne sert que s'il n'y en a pas.
    let k = -1;
    for (let i = 0; i < g.p.length; i++) {
      const lat = g.lat0 + Math.floor(i / g.nLon) * g.pas;
      const lon = g.lon0 + (i % g.nLon) * g.pas;
      if (g.p[i] == null || lon < cadre.ouest || lon > cadre.est || lat < cadre.sud || lat > 60) continue;
      if (k < 0 || (type === 'A' ? g.p[i]! > g.p[k]! : g.p[i]! < g.p[k]!)) k = i;
    }
    const extreme = k < 0 ? null : Math.round(g.p[k]! / 10);
    if (extreme != null && (type === 'A' ? !c && extreme >= 1020 : extreme <= Math.min(1008, (c?.hpa ?? 2000) - 4))) {
      return { hpa: extreme, lieu: lieuEurope(g.lat0 + Math.floor(k / g.nLon) * g.pas, g.lon0 + (k % g.nLon) * g.pas), bord: true };
    }
    return c ? { hpa: c.hpa, lieu: lieuEurope(c.lat, c.lon) } : null;
  };
  const p = pressionEn(g, zone.lon, zone.lat);
  return { pression: p == null ? null : Math.round(p), anticyclone: premier('A'), depression: premier('D') };
}

export interface SituationJet {
  /** Vent le plus fort (km/h, arrondi à 10) sur le cadre Europe, et son lieu. */
  max: number;
  lieu: string;
  /** Vent à 300 hPa au-dessus de la zone. */
  zone: number | null;
  /** Passage du jet à la longitude de Paris : latitude du maximum et vitesse. */
  axe: { lat: number; kmh: number } | null;
}

export function situationJet(g: GrilleEurope, zone: { lat: number; lon: number }): SituationJet | null {
  if (!g.jet) return null;
  const { v, pas, nLon } = g.jet;
  const cadre = CADRES.cep;
  let k = -1;
  for (let i = 0; i < v.length; i++) {
    const lon = g.lon0 + (i % nLon) * pas;
    const lat = g.lat0 + Math.floor(i / nLon) * pas;
    if (v[i] == null || lon < cadre.ouest || lon > cadre.est || lat < cadre.sud || lat > 60) continue;
    if (k < 0 || v[i]! > v[k]!) k = i;
  }
  if (k < 0) return null;
  let axe: SituationJet['axe'] = null;
  for (let lat = 34; lat <= 60; lat += 0.5) {
    const kmh = jetEn(g, v, 2.35, lat);
    if (kmh != null && (!axe || kmh > axe.kmh)) axe = { lat, kmh: Math.round(kmh / 10) * 10 };
  }
  const ici = jetEn(g, v, zone.lon, zone.lat);
  return {
    max: Math.round(v[k]! / 100) * 10,
    lieu: lieuEurope(g.lat0 + Math.floor(k / nLon) * pas, g.lon0 + (k % nLon) * pas),
    zone: ici == null ? null : Math.round(ici / 10) * 10,
    axe,
  };
}

export interface ComparaisonTexte {
  unite: 'mm' | 'km/h';
  /** Valeur de chaque modèle qui couvre toute la période, au lieu où la moyenne des modèles est la plus forte. */
  lieu: string;
  valeurs: { modele: string; valeur: number }[];
}

export type IdPoint = 'europe' | 'jet' | 'pluie' | 'vent' | 'neige' | 'tmax' | 'tmin' | 'modeles';
export interface PointRetenu {
  id: IdPoint;
  icone: string;
  titre: string;
  texte: string;
}

const majuscule = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const enumerer = (l: string[]) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} et ${l[l.length - 1]}`);
/** « Isère 10 cm », « Cantal -0,1°C » : virgule décimale, « °C » collé au nombre. */
const citer = (l: PointTexte[], unite: string) => enumerer(l.map((p) => `${p.lieu} ${String(p.valeur).replace('.', ',')}${unite === '°C' ? '' : ' '}${unite}`));
const VENT_FORT = 60;

/** « Écart faible », « écart sensible » ou « désaccord » entre la plus basse et la plus haute valeur des modèles. */
export function accordModeles(valeurs: number[], unite: 'mm' | 'km/h'): 'bon' | 'moyen' | 'faible' | null {
  if (valeurs.length < 2) return null;
  const min = Math.min(...valeurs);
  const max = Math.max(...valeurs);
  const ecart = max - min;
  const tolerance = unite === 'mm' ? 5 : 15;
  if (ecart <= Math.max(tolerance, max * 0.25)) return 'bon';
  return ecart <= Math.max(tolerance * 2, max * 0.5) ? 'moyen' : 'faible';
}

function phraseComparaison(c: ComparaisonTexte): string {
  const tri = [...c.valeurs].sort((a, b) => a.valeur - b.valeur);
  const bas = tri[0];
  const haut = tri[tri.length - 1];
  const accord = accordModeles(c.valeurs.map((v) => v.valeur), c.unite);
  const quoi = `${c.unite === 'mm' ? 'Pluie' : 'Rafales'} (${c.lieu})`;
  if (c.unite === 'mm' && haut.valeur < 1) return `Pluie : aucun des ${tri.length} modèles n’en prévoit de significative.`;
  if (bas.valeur === haut.valeur) return `${quoi} : les ${tri.length} modèles donnent tous ${haut.valeur} ${c.unite}.`;
  const avis = accord === 'bon' ? 'les modèles sont proches' : accord === 'moyen' ? 'les modèles diffèrent un peu' : 'les modèles ne sont pas d’accord';
  return `${quoi} : ${avis}, de ${bas.valeur} ${c.unite} pour ${bas.modele} à ${haut.valeur} ${c.unite} pour ${haut.modele}.`;
}

export interface DonneesRetenir {
  date: string;
  debut: string;
  fin: string;
  modelePrincipal: string;
  europe: SituationEurope | null;
  jet: SituationJet | null;
  /** Classements du modèle principal, de la plus forte valeur à la plus faible (déjà arrondies). */
  pluie: PointTexte[];
  vent: PointTexte[];
  /** Températures maximales (de la plus chaude) et minimales (de la plus froide) du modèle principal, si le thème du dossier les montre. */
  tmax?: PointTexte[];
  tmin?: PointTexte[];
  /** Neige fraîche sur la période (cm), de la plus forte : communes de montagne (1 000 m et plus) et points de plaine, si le thème les montre. */
  neigeMontagne?: PointTexte[];
  neigePlaine?: PointTexte[];
  /** Fin réelle du modèle principal s'il ne couvre pas toute la période : « jeudi 17 décembre à 13h ». */
  finModele: string | null;
  comparaisons: ComparaisonTexte[];
}

/** Les points de la planche, dans l'ordre des cartes ; un point sans donnée n'est pas écrit. */
export function pointsARetenir(d: DonneesRetenir): PointRetenu[] {
  const points: PointRetenu[] = [];
  const periode = periodeEcrite(d.debut, d.fin);
  const jusqua = d.finModele ? ` Le modèle ${d.modelePrincipal} s’arrête ${d.finModele}.` : '';

  if (d.europe) {
    const { pression, anticyclone, depression } = d.europe;
    const phrases: string[] = [];
    if (pression != null) phrases.push(`${majuscule(jourEcrit(d.date))}, pression de ${pression} hPa sur la zone (${pression >= 1020 ? 'conditions anticycloniques' : pression <= 1008 ? 'basses pressions' : 'proche de la normale'}).`);
    if (anticyclone) phrases.push(`${anticyclone.bord ? 'Hautes pressions jusqu’à' : 'Anticyclone à'} ${anticyclone.hpa} hPa ${anticyclone.lieu}.`);
    if (depression) phrases.push(`${depression.bord ? 'Basses pressions jusqu’à' : 'Dépression à'} ${depression.hpa} hPa ${depression.lieu}.`);
    if (phrases.length) points.push({ id: 'europe', icone: '🌀', titre: 'Situation en Europe', texte: phrases.join(' ') });
  }

  if (d.jet) {
    const { max, lieu, zone, axe } = d.jet;
    const phrases = [`Jusqu’à ${max} km/h vers 9 000 m d’altitude, ${lieu}.`];
    if (axe) {
      phrases.push(
        axe.kmh < 120
          ? `Pas de courant rapide à la longitude de Paris (${axe.kmh} km/h au plus).`
          : `À la longitude de Paris, il passe ${axe.lat > 51 ? 'au nord de la France' : axe.lat < 42.5 ? 'au sud de la France' : axe.lat >= 46.5 ? 'sur la moitié nord de la France' : 'sur la moitié sud de la France'} avec ${axe.kmh} km/h.`
      );
    }
    if (zone != null) phrases.push(`Au-dessus de la zone : ${zone} km/h${zone < PALIERS_JET[0][0] ? ', vent faible en altitude' : ''}.`);
    points.push({ id: 'jet', icone: '💨', titre: 'Jet stream', texte: phrases.join(' ') });
  }

  if (d.pluie.length) {
    const arroses = d.pluie.filter((p) => p.valeur >= 1);
    const texte =
      arroses.length === 0
        ? `Pas de pluie significative ${periode}.`
        : `${majuscule(periode)}, les plus forts cumuls : ${citer(arroses.slice(0, 3), 'mm')}.${arroses.length < d.pluie.length ? ` Moins de 1 mm en ${d.pluie.length - arroses.length} point${d.pluie.length - arroses.length > 1 ? 's' : ''} sur ${d.pluie.length}.` : ''}`;
    points.push({ id: 'pluie', icone: '🌧️', titre: 'Pluie', texte: texte + jusqua });
  }

  if (d.vent.length) {
    const forts = d.vent.filter((p) => p.valeur >= VENT_FORT);
    const texte =
      forts.length === 0
        ? `Pas de vent fort ${periode} : ${d.vent[0].valeur} km/h au plus (${d.vent[0].lieu}).`
        : `Rafales les plus fortes ${periode} : ${citer(forts.slice(0, 3), 'km/h')}.`;
    points.push({ id: 'vent', icone: '🚩', titre: 'Vent', texte: texte + (d.pluie.length ? '' : jusqua) });
  }

  if (d.neigeMontagne?.length || d.neigePlaine) {
    const haut = (d.neigeMontagne ?? []).filter((p) => p.valeur >= 1);
    const bas = (d.neigePlaine ?? []).filter((p) => p.valeur >= 1);
    const phrases = [
      d.neigeMontagne?.length ? (haut.length ? `${majuscule(periode)}, en montagne : ${citer(haut.slice(0, 3), 'cm')}.` : `Pas de neige fraîche en montagne ${periode}.`) : '',
      d.neigePlaine ? (bas.length ? `En plaine : ${citer(bas.slice(0, 3), 'cm')}.` : 'Pas de neige en plaine.') : '',
    ].filter(Boolean);
    points.push({ id: 'neige', icone: '🌨️', titre: 'Neige', texte: phrases.join(' ') + (d.pluie.length || d.vent.length ? '' : jusqua) });
  }

  if (d.tmax?.length) {
    const t = d.tmax;
    points.push({ id: 'tmax', icone: '🌡️', titre: 'Maximales', texte: `${majuscule(periode)}, les maximales les plus élevées : ${citer(t.slice(0, 3), '°C')}.${t[0].valeur >= 35 ? ' Chaleur forte : 35°C et plus.' : t[0].valeur >= 30 ? ' Il fait très chaud : 30°C et plus.' : ''}${d.pluie.length || d.vent.length ? '' : jusqua}` });
  }
  if (d.tmin?.length) {
    const t = d.tmin;
    points.push({ id: 'tmin', icone: '❄️', titre: 'Minimales', texte: `${majuscule(periode)}, les minimales les plus basses : ${citer(t.slice(0, 3), '°C')}.${t[0].valeur <= -10 ? ' Froid intense : -10°C et moins.' : t[0].valeur <= 0 ? ' Il gèle : 0°C et moins.' : ''}` });
  }

  const comparaisons = d.comparaisons.filter((c) => c.valeurs.length >= 2);
  if (comparaisons.length) points.push({ id: 'modeles', icone: '⚖️', titre: 'Accord des modèles', texte: comparaisons.map(phraseComparaison).join(' ') });
  // Espace insécable entre le nombre et l'unité : « 80 km/h » ne se coupe pas en fin de ligne.
  return points.map((p) => ({ ...p, texte: p.texte.replace(/(\d) (mm|km\/h|hPa|m|cm)(?![\p{L}])/gu, '$1\u00a0$2') }));
}
