import type { Famille, Portee } from '@/lib/records-temperature/types';
import { aLieu, heureDe, nombre, typographieFr } from './affiche-textes';
import { dureeSansGel, pasEncoreGele, type SansGel } from './dernier-gel';
import { dureeSansPluie } from './sans-pluie';
import type { SoleilPresse } from './soleil-week-end';
import type { VerglasPresse } from './verglas';
import { DEPARTEMENTS_FR } from './departements-fr';
import { nomPropre } from './noms-stations';
import { formatMm } from './pluie-totale';
import { periodeVariation, queLaVeille, type Variation24h } from './variation-24h';

/**
 * Studio Presse : chiffres du jour, sujets à la une et sujets à venir d'une zone, d'après les relevés, les records et les prévisions
 * déjà calculés par le serveur. Calcul pur, partagé avec la page (la zone se choisit dans le navigateur).
 */
export interface StationPresse {
  nom: string;
  dep: string;
  lat: number;
  lon: number;
  alt: number | null;
  /** Aujourd'hui : température du moment, maxi, mini, rafale (km/h), pluie (mm). */
  t?: number;
  /** Variation de la température en 24 heures. */
  dt?: number;
  /** Jours depuis la dernière pluie de 1 mm ou plus, et sa date en clair. */
  sec?: number;
  secm?: string;
  /** Jours depuis le dernier gel. */
  gel?: number;
  /** Date de ce gel, en clair. */
  gelm?: string;
  tx?: number;
  tn?: number;
  raf?: number;
  rr?: number;
  /** Dernière journée complète : maxi, mini, rafale, pluie, soleil (h). */
  txh?: number;
  tnh?: number;
  rafh?: number;
  rrh?: number;
  solh?: number;
  /** Pluie des 30 derniers jours complets (mm). */
  r30?: number;
  /** Normales de la date (1991-2020) : maxi et mini moyennes. */
  ntx?: number;
  ntn?: number;
  /** Records de ce jour du calendrier : [valeur, date en clair]. */
  rjx?: [number, string];
  rjn?: [number, string];
}
export interface RecordPresse {
  nom: string;
  dep: string;
  lat: number;
  lon: number;
  /** Station du réseau secondaire de Météo-France. */
  secondaire?: boolean;
  famille: Famille;
  portee: Portee;
  valeur: number;
  /** Ancien record : valeur et date (AAAA-MM-JJ). */
  avant: number;
  le: string;
}
export interface JourRecordsPresse { date: string; records: RecordPresse[] }
export interface DonneesPresse {
  /** Dernier relevé (ISO). */
  jusqua: string;
  /** Les deux instants comparés par `dt`. */
  variation?: Variation24h;
  sansGel?: SansGel;
  /** Nuit à venir et communes à risque de verglas ; absent tant que les prévisions ne sont pas lues. */
  verglas?: VerglasPresse;
  /** Soleil prévu le week-end dans les villes ; absent tant que les prévisions ne sont pas lues. */
  soleil?: SoleilPresse;
  /** Jour en cours, et jour des valeurs complètes (AAAA-MM-JJ). */
  jour: string;
  hier: string;
  /** Dernier jour compté dans la pluie des 30 jours. */
  finPluie: string;
  stations: StationPresse[];
  /** Records battus aujourd'hui (provisoire) puis la veille. */
  records: JourRecordsPresse[];
  /** Records que la médiane des modèles atteint les prochains jours. */
  menaces: JourRecordsPresse[];
  marees: { pic: string; coef: number }[];
}

export type IdCarte = 'altitude-zero' | 'confort-nuit' | 'pluie-365' | 'vacances-routes' | 'fissures' | 'surchauffe' | 'palmares' | 'palmares-froid' | 'deux-jours' | 'tableau-j1-j0' | 'tableau-j2-j1' | 'direct' | 'variation' | 'verglas' | 'soleil-week-end' | 'sans-pluie' | 'sans-gel' | 'maxi' | 'mini' | 'pluie-jour' | 'rafales-jour' | 'rafales-heures' | 'tx' | 'tn' | 'pluie' | 'rafales' | 'soleil' | 'pluie-totale' | 'pluie-normale' | 'sols' | 'sols-normale' | 'jour-passe' | 'pluie-manque' | 'nuits-ville' | 'bulles-annees' | 'histoire-station' | 'chauffage' | 'energie-solaire' | 'solaire-france' | 'gris-anticyclone' | 'ciel-gris' | 'noel-blanc' | 'neige-semaine' | 'bulletin-neige' | 'el-nino' | 'retro' | 'premier-40' | 'premieres-gelees' | 'derniere-neige' | 'duree-saisons' | 'tempetes' | 'risque-tempete' | 'vent-routes' | 'meteo-routes' | 'brouillard' | 'activites' | 'abri-vent' | 'temperature-mer' | 'vagues' | 'vagues-france' | 'vent-littoral' | 'vrai-faux' | 'pleine-lune' | 'duel-villes' | 'tour-meteo' | 'nao-zonal' | 'regimes-temps' | 'froid-nuits' | 'soleil-carte' | 'records-departements' | 'vigilances-rouges' | 'annee-departements' | 'loi-montagne' | 'soleil-lever' | 'population-2070' | 'indicateur-thermique' | 'tempete-europe' | 'passe-prevision' | 'neige-stations' | 'production-solaire' | 'production-eolienne' | 'pluie-neige' | 'aquaplanage' | 'bilan-annee' | 'mois-annee' | 'gelee-blanche' | 'reveillon' | 'nouvel-an' | 'jours-sans-degel' | 'gelees-evolution' | 'pluies-extremes' | 'amplitude' | 'contraste' | 'quiz' | 'evolution-saisons' | 'bilan-passe' | 'jours-gel' | 'jours-chaud' | 'froid' | 'eau' | 'nappes' | 'croise-temps' | 'croise-sols' | 'fiche-climat' | 'bilan-departement' | 'jamais-pluie' | 'jamais-temperature' | 'jamais-pluie-annee' | 'jamais-temperature-annee' | 'ecart' | 'ecart-mois' | 'record-maxi-jour' | 'record-mini-jour';
export interface Sujet {
  id: string;
  /** Importance, de 0 à 100. */
  note: number;
  rubrique: string;
  couleur: string;
  titre: string;
  texte: string;
  carte?: IdCarte;
  lien?: { href: string; nom: string };
}
export interface Chiffre {
  id: string;
  icone: string;
  nom: string;
  valeur: string;
  detail: string;
  carte?: IdCarte;
}

/** Comme sur les affiches de température : les stations de montagne sont écartées. */
export const ALT_MAX = 1000;
type Cle = 't' | 'dt' | 'sec' | 'gel' | 'tx' | 'tn' | 'raf' | 'rr' | 'txh' | 'tnh' | 'rafh' | 'rrh' | 'solh' | 'r30';
const TEMPERATURES = new Set<string>(['t', 'dt', 'sec', 'gel', 'tx', 'tn', 'txh', 'tnh']);

const dateUtc = (iso: string) => new Date(`${iso}T12:00:00Z`);
/** « mercredi 23 décembre ». */
export const jourEnClair = (iso: string) => dateUtc(iso).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).replace(/ 1 /, ' 1er ');
const jourMois = (iso: string) => dateUtc(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', timeZone: 'UTC' }).replace(/^1 /, '1er ');
const degres = (v: number) => `${nombre(v)}°C`;
const signe = (v: number) => `${v > 0 ? '+' : ''}${degres(v)}`;
const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`;
const capitale = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** « à Mijoux (Ain) » ; sans le département quand la zone est un département. */
const ou = (s: { nom: string; dep: string }, avecDep: boolean) => aLieu(`${nomPropre(s.nom)}${avecDep && DEPARTEMENTS_FR[s.dep] ? ` (${DEPARTEMENTS_FR[s.dep]})` : ''}`);

function mesures(stations: StationPresse[], cle: Cle) {
  const liste = stations.filter((s) => s[cle] != null && (!TEMPERATURES.has(cle) || (s.alt ?? 0) <= ALT_MAX)).map((s) => ({ s, v: s[cle]! }));
  return liste.sort((a, b) => b.v - a.v);
}

/** Écart moyen à la normale de la date sur la dernière journée complète : moyenne des maxi et des mini, stations qui ont une normale. */
export function ecartNormale(stations: StationPresse[]): { ecart: number; n: number } | null {
  const e = stations.flatMap((s) => (s.txh != null && s.tnh != null && s.ntx != null && s.ntn != null && (s.alt ?? 0) <= ALT_MAX ? [(s.txh + s.tnh - s.ntx - s.ntn) / 2] : []));
  return e.length < 3 ? null : { ecart: Math.round((e.reduce((a, b) => a + b, 0) / e.length) * 10) / 10, n: e.length };
}

export function chiffresDuJour(d: DonneesPresse, stations: StationPresse[], avecDep: boolean): { aujourdhui: Chiffre[]; hier: Chiffre[] } {
  const un = (id: string, icone: string, nom: string, cle: Cle, carte: IdCarte, format: (v: number) => string, basse = false): Chiffre[] => {
    const m = mesures(stations, cle);
    if (!m.length) return [];
    const x = basse ? m[m.length - 1] : m[0];
    // Pluie et rafales nulles partout : rien à dire d'une station en particulier.
    if (!TEMPERATURES.has(cle) && x.v <= 0) return [{ id, icone, nom, valeur: format(0), detail: cle === 'solh' ? 'aucun rayon de soleil' : 'rien de mesuré', carte }];
    return [{ id, icone, nom, valeur: format(x.v), detail: typographieFr(ou(x.s, avecDep)), carte }];
  };
  const vent = (v: number) => `${Math.round(v)} km/h`;
  const eau = (v: number) => `${formatMm(v)} mm`;
  const battus = d.records.find((r) => r.date === d.jour)?.records.length ?? 0;
  const e = ecartNormale(stations);
  // Le matin, la maximale du jour n'a pas encore de sens : la température la plus froide du moment prend sa place.
  const apresMidi = heureDe(d.jusqua) >= 13;
  return {
    aujourdhui: [
      ...un('chaud', '🌡️', 'Le plus doux en ce moment', 't', 'direct', degres),
      ...(apresMidi ? un('tx', '🔥', 'Maxi du jour', 'tx', 'maxi', degres) : un('froid', '🧊', 'Le plus froid en ce moment', 't', 'direct', degres, true)),
      ...un('tn', '❄️', 'Mini depuis minuit', 'tn', 'mini', degres, true),
      ...un('raf', '💨', 'Plus forte rafale', 'raf', 'rafales-jour', vent),
      ...un('rr', '💧', 'Plus forte pluie', 'rr', 'pluie-jour', eau),
      ...(d.records.some((r) => r.date === d.jour) ? [{ id: 'records', icone: '🏆', nom: 'Records battus', valeur: String(battus), detail: battus ? 'aujourd’hui, provisoire' : 'aucun pour l’instant' }] : []),
    ],
    hier: [
      ...un('txh', '🔥', 'Maxi', 'txh', 'tx', degres),
      ...un('tnh', '❄️', 'Mini', 'tnh', 'tn', degres, true),
      ...un('rafh', '💨', 'Plus forte rafale', 'rafh', 'rafales', vent),
      ...un('rrh', '💧', 'Plus forte pluie', 'rrh', 'pluie', eau),
      ...un('solh', '☀️', 'Le plus de soleil', 'solh', 'soleil', (v) => `${nombre(v)} h`),
      ...(e ? [{ id: 'normale', icone: '📊', nom: 'Écart à la normale', valeur: signe(e.ecart), detail: `moyenne de ${e.n} stations`, carte: 'ecart' as const }] : []),
    ],
  };
}

export const RANG: Portee[] = ['absolute', 'monthly', 'fortnight', 'daily'];
const NOTE: Record<Portee, number> = { absolute: 92, monthly: 78, fortnight: 58, daily: 38 };
export const NATURE = (f: Famille, mois: number) => (f === 'cold' ? 'froid' : f === 'tropical' ? 'nuit chaude' : mois >= 11 || mois <= 3 ? 'douceur' : 'chaleur');
export const PORTEE = (p: Portee, date: string) => {
  const mois = dateUtc(date).toLocaleDateString('fr-FR', { month: 'long', timeZone: 'UTC' });
  return p === 'absolute' ? 'absolu' : p === 'monthly' ? `pour un mois ${/^[ao]/.test(mois) ? 'd’' : 'de '}${mois}` : p === 'fortnight' ? 'pour cette quinzaine' : `pour un ${jourMois(date)}`;
};

/** Un sujet par sorte de record (douceur, froid), sur la portée la plus forte atteinte. */
function sujetsRecords(j: JourRecordsPresse, avecDep: boolean, prevu: boolean, provisoire: boolean): Sujet[] {
  const familles: Famille[] = ['heat', 'cold', 'tropical'];
  return familles.flatMap((f): Sujet[] => {
    const tous = j.records.filter((r) => r.famille === f);
    const portee = RANG.find((p) => tous.some((r) => r.portee === p));
    if (!portee) return [];
    const haut = f === 'cold' ? -1 : 1;
    const forts = tous.filter((r) => r.portee === portee).sort((a, b) => haut * (b.valeur - b.avant) - haut * (a.valeur - a.avant));
    const nature = NATURE(f, Number(j.date.slice(5, 7)));
    const n = forts.length;
    const quand = jourEnClair(j.date);
    const exemples = forts.slice(0, 3).map((r) => `${degres(r.valeur)} ${ou(r, avecDep)}, contre ${degres(r.avant)} en ${r.le.slice(0, 4)}`);
    const autres = tous.length - n;
    return [{
      id: `records-${prevu ? 'prevus' : 'battus'}-${f}-${j.date}`,
      note: Math.min(100, NOTE[portee] + Math.min(22, Math.round(5 * Math.log2(n))) - (prevu ? 8 : 0)),
      rubrique: prevu ? 'Records possibles' : 'Records battus',
      couleur: f === 'cold' ? '#1d4ed8' : '#c2410c',
      titre: prevu
        ? `${capitale(quand)} : ${n > 1 ? `${n} records` : 'un record'} de ${nature} possible${n > 1 ? 's' : ''} ${portee === 'daily' ? 'pour la date' : PORTEE(portee, j.date)}`
        : `${n > 1 ? `${n} records` : 'Un record'} de ${nature} ${provisoire ? PORTEE(portee, j.date) : `${portee === 'daily' ? 'pour la date' : PORTEE(portee, j.date)}, ${quand}`}`,
      texte: `${prevu ? 'D’après la médiane de nos modèles' : provisoire ? 'Valeurs provisoires' : 'Valeurs mesurées'} : ${exemples.join(' ; ')}.${autres > 0 ? ` S’y ajoute${autres > 1 ? 'nt' : ''} ${pluriel(autres, 'record')} de ${nature} de moindre portée.` : ''}`,
      carte: prevu ? undefined : f === 'cold' || f === 'tropical' ? (provisoire ? 'mini' : 'tn') : provisoire ? 'maxi' : 'tx',
      lien: { href: '/outils/records-temperature/', nom: 'Voir les records' },
    }];
  });
}

const borner = (v: number) => Math.max(0, Math.min(100, Math.round(v)));

/** Sujets de la zone, du plus fort au plus faible. `lieu` : « en France », « sur les Pyrénées-Orientales »… */
export function sujetsPresse(d: DonneesPresse, stations: StationPresse[], records: JourRecordsPresse[], lieu: string, avecDep: boolean): Sujet[] {
  const sujets: Sujet[] = records.flatMap((j) => sujetsRecords(j, avecDep, false, j.date === d.jour));
  const hier = jourEnClair(d.hier);
  /** Un département a des écarts plus petits que la France : ses seuils sont plus bas. */
  const s0 = avecDep ? { vent: 80, pluie: 20, normale: 2.5, variation: 2.5, contraste: 12 } : { vent: 60, pluie: 10, normale: 1.5, variation: 2.5, contraste: 8 };
  const suite = (m: { s: StationPresse; v: number }[], format: (v: number) => string) => m.slice(1, 4).map((x) => `${format(x.v)} ${ou(x.s, avecDep)}`).join(', ');
  const eau = (v: number) => `${formatMm(v)} mm`;
  const vent = (v: number) => `${Math.round(v)} km/h`;

  // Vent et pluie : aujourd'hui et la veille, à partir de seuils qui méritent un sujet.
  for (const [cle, quand, carte] of [['raf', 'depuis minuit', 'rafales-jour'], ['rafh', hier, 'rafales']] as const) {
    const m = mesures(stations, cle);
    if (!m.length || m[0].v < s0.vent) continue;
    const forts = m.filter((x) => x.v >= 100).length;
    sujets.push({
      id: `vent-${cle}`, note: borner(m[0].v * 0.42 + Math.min(20, forts * 0.8) + (cle === 'raf' ? 6 : 0)), rubrique: 'Vent', couleur: '#0f766e', carte,
      titre: `Vent : jusqu’à ${vent(m[0].v)} ${ou(m[0].s, avecDep)}, ${quand}`,
      texte: `${m.length > 1 ? `Autres rafales fortes : ${suite(m, vent)}. ` : ''}${forts ? `${pluriel(forts, 'station')} à 100 km/h ou plus.` : 'Aucune station n’atteint 100 km/h.'}`,
    });
  }
  for (const [cle, quand, carte] of [['rr', 'depuis minuit', 'pluie-jour'], ['rrh', hier, 'pluie']] as const) {
    const m = mesures(stations, cle);
    if (!m.length || m[0].v < s0.pluie) continue;
    const forts = m.filter((x) => x.v >= s0.pluie).length;
    sujets.push({
      id: `pluie-${cle}`, note: borner(22 + m[0].v * 0.45 + Math.min(15, forts * 0.4) + (cle === 'rr' ? 6 : 0)), rubrique: 'Pluie', couleur: '#1d4ed8', carte,
      titre: `Pluie : ${eau(m[0].v)} ${ou(m[0].s, avecDep)}, ${quand}`,
      texte: `${m.length > 1 ? `Ensuite : ${suite(m, eau)}. ` : ''}${pluriel(forts, 'station')} ${forts > 1 ? 'ont' : 'a'} relevé ${s0.pluie} mm ou plus.`,
    });
  }
  // Écart à la normale.
  const e = ecartNormale(stations);
  if (e && Math.abs(e.ecart) >= s0.normale) {
    const chaud = e.ecart > 0;
    sujets.push({
      id: 'normale', note: borner(28 + Math.abs(e.ecart) * 7.5), rubrique: 'Écart à la normale', couleur: chaud ? '#c2410c' : '#1d4ed8', carte: 'ecart',
      titre: `${capitale(hier)} : ${nombre(Math.abs(e.ecart))}°C ${chaud ? 'au-dessus' : 'au-dessous'} de la normale ${lieu}`,
      texte: `Écart moyen de ${pluriel(e.n, 'station')} (maxi et mini de la journée) par rapport à la normale 1991-2020 de la date.`,
    });
  }
  // Net changement par rapport à la même heure la veille.
  const dt = mesures(stations, 'dt');
  const change = Math.round((dt.reduce((a, x) => a + x.v, 0) / (dt.length || 1)) * 10) / 10;
  if (d.variation && dt.length >= 3 && Math.abs(change) >= s0.variation) {
    const hausse = change > 0;
    const forts = hausse ? dt : [...dt].reverse();
    sujets.push({
      id: 'variation', note: borner(26 + Math.abs(change) * 7.5), rubrique: 'Variation en 24 h', couleur: hausse ? '#c2410c' : '#1d4ed8', carte: 'variation',
      titre: `${nombre(Math.abs(change))}°C de ${hausse ? 'plus' : 'moins'} que ${queLaVeille(d.variation)} ${lieu}`,
      texte: `Moyenne de ${pluriel(dt.length, 'station')}, ${periodeVariation(d.variation)}. ${hausse ? 'Les plus fortes hausses' : 'Les plus fortes baisses'} : ${forts.slice(0, 3).map((x) => `${signe(x.v)} ${ou(x.s, avecDep)}`).join(', ')}.`,
    });
  }
  // Gel, froid, chaleur.
  const tn = mesures(stations, 'tn');
  const gel = tn.filter((x) => x.v <= 0);
  if (gel.length && tn.length >= 3) {
    const bas = tn[tn.length - 1];
    const part = gel.length / tn.length;
    sujets.push({
      id: 'gel', note: borner(16 + part * 34 + Math.max(0, -bas.v) * 2.4), rubrique: 'Gel', couleur: '#0369a1', carte: 'mini',
      titre: `Gel : ${degres(bas.v)} ${ou(bas.s, avecDep)} depuis minuit`,
      texte: `${pluriel(gel.length, 'station')} sur ${tn.length} (à moins de 1000 m d’altitude) ${gel.length > 1 ? 'sont descendues' : 'est descendue'} à 0°C ou moins.`,
    });
  }
  // Temps sec : une part notable des stations sans pluie depuis quinze jours.
  const secs15 = mesures(stations, 'sec');
  const longs = secs15.filter((x) => x.v >= 15);
  if (secs15.length >= 3 && longs.length / secs15.length >= 0.1) {
    const long = secs15[0];
    sujets.push({
      id: 'sans-pluie', note: borner(22 + (longs.length / secs15.length) * 30 + Math.min(25, long.v / 3)), rubrique: 'Sans pluie', couleur: '#92400e', carte: 'sans-pluie',
      titre: `${capitale(lieu)} : pas de pluie depuis 15 jours ou plus pour ${pluriel(longs.length, 'station')} sur ${secs15.length}`,
      texte: `Le plus longtemps : ${dureeSansPluie(long.v, long.s.secm)} sans pluie ${ou(long.s, avecDep)} (${long.s.secm}). Un jour de pluie compte à partir de 1 mm.`,
    });
  }
  // Saison froide (octobre à mars) : la part des stations où il n'a pas encore gelé.
  const gels = d.sansGel && !/-0[4-9]-/.test(d.jour) ? mesures(stations, 'gel') : [];
  const jamaisGele = gels.filter((x) => pasEncoreGele(x.v, d.jour));
  if (d.sansGel && gels.length >= 3 && jamaisGele.length) {
    const part = jamaisGele.length / gels.length;
    const long = gels[0];
    sujets.push({
      id: 'sans-gel', note: borner(24 + part * 40 + (long.v >= 300 ? 6 : 0)), rubrique: 'Sans gel', couleur: '#b45309', carte: 'sans-gel',
      titre: part === 1 ? `Toujours pas de gel cette saison ${lieu}` : `${capitale(lieu)} : pas encore de gel cette saison pour ${pluriel(jamaisGele.length, 'station')} sur ${gels.length}`,
      texte: `Le plus longtemps : ${dureeSansGel(long.v, long.s.gelm)} sans gel ${ou(long.s, avecDep)} (${long.s.gelm}). Stations à moins de 1000 m d’altitude.`,
    });
  }
  const txh = mesures(stations, 'txh');
  if (txh.length && txh[0].v >= 32) {
    const n = txh.filter((x) => x.v >= 35).length;
    sujets.push({
      id: 'chaleur', note: borner(20 + (txh[0].v - 30) * 5.5), rubrique: 'Chaleur', couleur: '#c2410c', carte: 'tx',
      titre: `Chaleur : ${degres(txh[0].v)} ${ou(txh[0].s, avecDep)}, ${hier}`,
      texte: `Ensuite : ${suite(txh, degres)}. ${pluriel(n, 'station')} à 35°C ou plus.`,
    });
  }
  // Contraste entre la station la plus douce et la plus froide au même moment.
  const t = mesures(stations, 't');
  if (t.length >= 3) {
    const [haut, bas] = [t[0], t[t.length - 1]];
    const ecart = haut.v - bas.v;
    if (ecart >= s0.contraste) sujets.push({
      id: 'contraste', note: borner(10 + ecart * 1.5), rubrique: 'Contraste', couleur: '#7c3aed', carte: 'direct',
      titre: `${Math.round(ecart)}°C d’écart en ce moment entre ${nomPropre(haut.s.nom)} et ${nomPropre(bas.s.nom)}`,
      texte: `${degres(haut.v)} ${ou(haut.s, avecDep)} et ${degres(bas.v)} ${ou(bas.s, avecDep)} au même moment.`,
    });
  }
  // Soleil de la veille.
  const sol = mesures(stations, 'solh');
  if (sol.length >= 3) {
    const moyenne = sol.reduce((a, x) => a + x.v, 0) / sol.length;
    const sans = sol.filter((x) => x.v < 0.1).length;
    if (sans / sol.length >= 0.5) sujets.push({
      id: 'grisaille', note: borner(20 + (sans / sol.length) * 25), rubrique: 'Soleil', couleur: '#64748b', carte: 'soleil',
      titre: `Grisaille : aucun soleil pour ${sans} stations sur ${sol.length}, ${hier}`,
      texte: `En moyenne ${nombre(moyenne)} h de soleil ${lieu}. Le plus ensoleillé : ${nombre(sol[0].v)} h ${ou(sol[0].s, avecDep)}.`,
    });
    else if (sol[0].v >= 5) sujets.push({
      id: 'soleil', note: borner(12 + sol[0].v * 1.2), rubrique: 'Soleil', couleur: '#b45309', carte: 'soleil',
      titre: `Soleil : ${nombre(sol[0].v)} h ${ou(sol[0].s, avecDep)}, ${hier}`,
      texte: `En moyenne ${nombre(moyenne)} h de soleil ${lieu}. Ensuite : ${suite(sol, (v) => `${nombre(v)} h`)}.`,
    });
  }
  // Pluie des 30 derniers jours : zone la plus arrosée et la plus sèche.
  const r30 = mesures(stations, 'r30');
  if (r30.length >= 3) {
    const [haut, bas] = [r30[0], r30[r30.length - 1]];
    const secs = r30.filter((x) => x.v < 10).length;
    sujets.push({
      id: 'pluie-30j', note: borner(18 + Math.min(20, haut.v / 25) + (secs / r30.length) * 40), rubrique: 'Pluie sur 30 jours', couleur: '#1e40af', carte: 'pluie-totale',
      titre: `En 30 jours : ${eau(haut.v)} ${ou(haut.s, avecDep)}, ${eau(bas.v)} ${ou(bas.s, avecDep)}`,
      texte: `Pluie additionnée jusqu’au ${jourMois(d.finPluie)}.${secs ? ` ${pluriel(secs, 'station')} sur ${r30.length} à moins de 10 mm.` : ''}`,
    });
  }
  // Le même thème deux fois (le vent d'aujourd'hui et celui de la veille…) : le second recule, pour varier la une.
  const vus = new Set<string>();
  return sujets
    .sort((a, b) => b.note - a.note)
    .map((s) => {
      const theme = `${s.rubrique}|${s.couleur}`;
      const deja = vus.has(theme);
      vus.add(theme);
      return { ...s, note: deja ? Math.max(0, s.note - 20) : s.note, titre: typographieFr(s.titre), texte: typographieFr(s.texte) };
    })
    .sort((a, b) => b.note - a.note);
}

/** Départements des côtes de la mer du Nord, de la Manche et de l'Atlantique : là où le coefficient de marée a un sens (pas sur la Méditerranée). */
export const DEPARTEMENTS_MAREES = new Set(['59', '62', '80', '76', '27', '14', '50', '35', '22', '29', '56', '44', '85', '17', '33', '40', '64']);
/** Les grandes marées seulement si la zone touche ces côtes. */
export const mareesDeZone = (marees: DonneesPresse['marees'], dans: (dep: string) => boolean) => ([...DEPARTEMENTS_MAREES].some(dans) ? marees : []);

/** Prochains sujets : records possibles jour par jour, puis grandes marées. */
export function sujetsAVenir(menaces: JourRecordsPresse[], marees: DonneesPresse['marees'], avecDep: boolean): Sujet[] {
  return [
    ...menaces.flatMap((j) => sujetsRecords(j, avecDep, true, true)),
    ...marees.map((m): Sujet => ({
      id: `maree-${m.pic}`, note: m.coef - 40, rubrique: 'Mer', couleur: '#0369a1',
      titre: `Grande marée ${jourEnClair(m.pic)} : coefficient ${m.coef}`,
      texte: 'Coefficient calculé pour Brest, valable sur les côtes de la Manche et de l’Atlantique.',
      lien: { href: '/outils/coefficients-maree/', nom: 'Voir la carte des marées' },
    })),
  ].map((s) => ({ ...s, titre: typographieFr(s.titre), texte: typographieFr(s.texte) }));
}

/** Records de ce jour du calendrier dans la zone : la valeur la plus haute et la plus basse, avec leur date. */
export function histoireDuJour(stations: StationPresse[], avecDep: boolean): { haut: string; bas: string } | null {
  const base = stations.filter((s) => (s.alt ?? 0) <= ALT_MAX);
  const haut = base.filter((s) => s.rjx).sort((a, b) => b.rjx![0] - a.rjx![0])[0];
  const bas = base.filter((s) => s.rjn).sort((a, b) => a.rjn![0] - b.rjn![0])[0];
  if (!haut || !bas) return null;
  const phrase = (s: StationPresse, r: [number, string]) => typographieFr(`${degres(r[0])} ${ou(s, avecDep)}, ${r[1]}`);
  return { haut: phrase(haut, haut.rjx!), bas: phrase(bas, bas.rjn!) };
}
