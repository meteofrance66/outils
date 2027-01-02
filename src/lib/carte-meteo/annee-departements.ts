/**
 * « Maxi et mini de l'année par département » : la température la plus haute (ou la plus basse) de l'année dans chaque département,
 * tirée du bilan de l'année préparé chaque matin sur le VPS (scripts/bilan-annee/bilan_annee.py : toutes les stations de Météo-France,
 * valeur douteuse pour Météo-France écartée, comme celle que les stations voisines ne confirment pas le même jour), sur la carte de
 * France par département. En janvier et février, l'année racontée est la précédente ; ensuite, l'année en cours depuis le 1er janvier.
 */
import { aLieu, nombre, typographieFr } from './affiche-textes';
import type { ExtremeAnnee, FichierAnnee, StationAnneeBrute } from './bilan-annee';
import { MOIS_FR } from './bilans-temperature';
import type { CarteDepartements, LegendeCarte, VilleCarte } from './carte-departements-dessin';
import { DEPARTEMENTS_FR } from './departements-fr';
import type { CasesClimat, TonClimat } from './fiche-climat';
import { ALTITUDE_MAX, datePalmares, nomPalmares, type RecordDepartement, type SensPalmares } from './palmares';
import { classeRecord, classesRecords, dansDepartement, degRecord } from './records-departements';
import { depPoste } from './stations-bilan';

export interface OptionsAnneeDepartements {
  sens: SensPalmares;
  /** Altitude des stations au plus (m) ; au-dessus de 2 200 m, ce sont des sommets. */
  alt: number;
  /** Départements de la zone (vide : la France). */
  zone: string[];
}

export interface BilanAnneeDepartements {
  annee: number;
  /** Dernier jour des relevés (AAAA-MM-JJ). */
  fin: string;
  /** Relevés jusqu'au 31 décembre. */
  entiere: boolean;
  sens: SensPalmares;
  alt: number;
  /** Extrême de chaque département, du plus marqué au moins marqué. */
  liste: RecordDepartement[];
  plus: RecordDepartement;
  moins: RecordDepartement;
  /** Extrême le plus marqué de la zone, s'il n'est pas celui de la France. */
  zone: RecordDepartement | null;
  /** Station plus haute que `alt` qui a fait plus fort que toute la carte (l'Aiguille du Midi pour le froid). */
  plusHaut: RecordDepartement | null;
  /** Mois le plus cité (1 à 12) et nombre de départements. */
  mois: { mois: number; nb: number };
  /** Départements à 40°C ou plus (chaleur), à −10°C ou moins (froid). */
  seuil: { v: number; nb: number };
}

const SEUILS: Record<SensPalmares, number> = { x: 40, n: -10 };

const extremeDe = (s: StationAnneeBrute, e: NonNullable<ExtremeAnnee>, dep: string): RecordDepartement => ({ v: e[0], jour: e[1], nom: nomPalmares(s[1]), dep, alt: s[5], lat: s[3], lon: s[4], brut: s[1] });

/** Extrême de l'année de chaque département. À égalité, la première date. Les stations corses sont rangées d'après leur commune. */
export function bilanAnneeDepartements(f: FichierAnnee, o: OptionsAnneeDepartements): BilanAnneeDepartements | null {
  const signe = o.sens === 'x' ? 1 : -1;
  const mieux = (e: NonNullable<ExtremeAnnee>, m: RecordDepartement | null | undefined) => !m || signe * (e[0] - m.v) > 0 || (e[0] === m.v && e[1] < m.jour);
  const meilleurs: Record<string, RecordDepartement> = {};
  let plusHaut: RecordDepartement | null = null;
  for (const s of f.stations) {
    const e = o.sens === 'x' ? s[6] : s[7];
    const dep = depPoste(s[0]);
    if (!e || !DEPARTEMENTS_FR[dep] || dep === '99') continue;
    if (s[5] > o.alt) {
      if (mieux(e, plusHaut)) plusHaut = extremeDe(s, e, dep);
    } else if (mieux(e, meilleurs[dep])) meilleurs[dep] = extremeDe(s, e, dep);
  }
  const liste = Object.values(meilleurs).sort((a, b) => signe * (b.v - a.v) || a.jour.localeCompare(b.jour) || a.dep.localeCompare(b.dep));
  if (!liste.length) return null;
  const parMois = new Map<number, number>();
  for (const l of liste) parMois.set(Number(l.jour.slice(5, 7)), (parMois.get(Number(l.jour.slice(5, 7))) ?? 0) + 1);
  const [mois, nb] = [...parMois].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0];
  const plus = liste[0];
  const dansZone = o.zone.length ? liste.filter((l) => o.zone.includes(l.dep)) : [];
  return {
    annee: f.annee,
    fin: f.fin,
    entiere: f.fin === `${f.annee}-12-31`,
    sens: o.sens,
    alt: o.alt,
    liste,
    plus,
    moins: liste[liste.length - 1],
    zone: dansZone[0] && dansZone[0] !== plus ? dansZone[0] : null,
    plusHaut: plusHaut && signe * (plusHaut.v - plus.v) > 0 ? plusHaut : null,
    mois: { mois, nb },
    seuil: { v: SEUILS[o.sens], nb: liste.filter((l) => signe * (l.v - SEUILS[o.sens]) >= 0).length },
  };
}

/* ---------- Textes ---------- */

const nomDep = (code: string) => DEPARTEMENTS_FR[code] ?? code;
const maj = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** « 22 juin », « 1er janvier » : l'année est dans le titre. */
export const jourAnnee = (iso: string) => datePalmares(iso).replace(/ \d{4}$/, '');
const metres = (alt: number) => `${alt.toLocaleString('fr-FR')} m`;
const MOT: Record<SensPalmares, string> = { x: 'maxi', n: 'mini' };
const seuilTexte = (b: BilanAnneeDepartements) => `${String(b.seuil.v).replace('-', '−')}°C ou ${b.sens === 'x' ? 'plus' : 'moins'}`;
const departements = (nb: number) => `${nb} département${nb > 1 ? 's' : ''}`;

export const titreAnneeDepartements = (b: BilanAnneeDepartements, nom: (r: RecordDepartement) => string) =>
  typographieFr(`Les ${MOT[b.sens]} de ${b.annee} par département : ${degRecord(b.plus.v)} ${aLieu(nom(b.plus))} (${nomDep(b.plus.dep)}) le ${jourAnnee(b.plus.jour)}`);

export function sousAnneeDepartements(b: BilanAnneeDepartements): string {
  const mesure = b.sens === 'x' ? 'La température la plus haute' : 'La température la plus basse';
  const quand = b.entiere ? `en ${b.annee}` : `du 1er janvier au ${datePalmares(b.fin)}`;
  const stations = b.alt >= ALTITUDE_MAX ? 'sommets de plus de 2 200 m à part' : `stations à ${metres(b.alt)} au plus`;
  return typographieFr(`${mesure} mesurée ${quand} dans chaque département, toutes stations Météo-France, ${stations}.`);
}

export const sourceAnneeDepartements = (b: Pick<BilanAnneeDepartements, 'annee' | 'fin' | 'entiere'>) =>
  typographieFr(`Source : Météo-France, relevés quotidiens de toutes les stations du 1er janvier au ${datePalmares(b.fin)}${b.entiere ? '' : ', données provisoires'}. Valeurs douteuses ou non confirmées par les stations voisines écartées.`);

/** Nom de la première case : « de France » seulement si aucune station n'a fait plus fort, sommets compris. */
function premiereCase(b: BilanAnneeDepartements): string {
  const quoi = b.sens === 'x' ? 'Le plus chaud' : 'Le plus froid';
  if (b.alt < ALTITUDE_MAX) return `${quoi} de la carte`;
  return b.plusHaut ? `${quoi} sous ${metres(b.alt)}` : `${quoi} de France`;
}

export function casesAnneeDepartements(b: BilanAnneeDepartements, nom: (r: RecordDepartement) => string): CasesClimat {
  const ton: TonClimat = b.sens === 'x' ? 'chaleur' : 'gel';
  const ligne = (r: RecordDepartement) => `${nom(r)} (${nomDep(r.dep)}), ${jourAnnee(r.jour)}`;
  const troisieme = b.zone
    ? { nom: nomDep(b.zone.dep), valeur: degRecord(b.zone.v), detail: `${nom(b.zone)}, ${jourAnnee(b.zone.jour)}`, ton }
    : { nom: b.sens === 'x' ? 'Le maxi le moins élevé' : 'Le mini le moins froid', valeur: degRecord(b.moins.v), detail: ligne(b.moins), ton };
  return {
    annee: [
      { nom: premiereCase(b), valeur: degRecord(b.plus.v), detail: ligne(b.plus), ton },
      { nom: 'Le mois le plus cité', valeur: maj(MOIS_FR[b.mois.mois - 1]), detail: `${departements(b.mois.nb)} sur ${b.liste.length}`, ton },
      troisieme,
    ],
    jours: [],
    records: [],
  };
}

export function texteAnneeDepartements(b: BilanAnneeDepartements, nom: (r: RecordDepartement) => string, source: string): string {
  const mot = MOT[b.sens];
  const ou = (r: RecordDepartement) => `${degRecord(r.v)} ${aLieu(nom(r))} (${nomDep(r.dep)}), le ${jourAnnee(r.jour)}`;
  const deFrance = b.alt >= ALTITUDE_MAX && !b.plusHaut ? ` : ${b.sens === 'x' ? 'le plus chaud' : 'le plus froid'} de France.` : '.';
  const filtre = b.alt < ALTITUDE_MAX ? ` (stations à ${metres(b.alt)} au plus)` : '';
  const mois = maj(MOIS_FR[b.mois.mois - 1]);
  return typographieFr([
    `${b.sens === 'x' ? '🔥' : '❄️'} Les ${mot} de ${b.annee} par département${filtre}${b.entiere ? '' : `, au ${jourAnnee(b.fin)}`}`,
    `🏆 ${ou(b.plus)}${deFrance}`,
    b.plusHaut ? `⛰️ Au-dessus de ${metres(b.alt)} : ${degRecord(b.plusHaut.v)} ${aLieu(nom(b.plusHaut))} (${metres(b.plusHaut.alt)}), le ${jourAnnee(b.plusHaut.jour)}.` : '',
    b.seuil.nb ? `📊 ${seuilTexte(b)} dans ${departements(b.seuil.nb)} sur ${b.liste.length}.` : '',
    `📅 ${mois} est le mois le plus cité : ${b.mois.nb > 1 ? `${b.mois.nb} départements y ont eu leur` : 'un département y a eu son'} ${mot} de l’année.`,
    b.zone ? `📍 ${maj(dansDepartement(b.zone.dep))} : ${degRecord(b.zone.v)} ${aLieu(nom(b.zone))}, le ${jourAnnee(b.zone.jour)}.` : '',
    `🌡️ ${b.sens === 'x' ? 'Le maxi le moins élevé' : 'Le mini le moins froid'} : ${ou(b.moins)}.`,
    source,
  ].filter(Boolean).join('\n\n'));
}

/* ---------- Carte ---------- */

export const pastilleAnnee = (b: Pick<BilanAnneeDepartements, 'annee' | 'entiere'>) => (b.entiere ? `ANNÉE ${b.annee}` : `${b.annee}, PROVISOIRE`);

export function carteAnneeDepartements(b: BilanAnneeDepartements, nom: (r: RecordDepartement) => string, sombre = false): CarteDepartements {
  const classes = classesRecords(b.liste.map((l) => l.v), b.sens, sombre);
  const couleurs: Record<string, string> = {};
  const textes: Record<string, string> = {};
  for (const l of b.liste) {
    couleurs[l.dep] = classeRecord(classes, l.v, b.sens).couleur;
    textes[l.dep] = nombre(l.v);
  }
  const ville = (r: RecordDepartement): VilleCarte => ({ nom: nom(r), lat: r.lat, lon: r.lon, valeur: degRecord(r.v), detail: jourAnnee(r.jour) });
  const legende: LegendeCarte = { type: 'classes', titre: `${maj(MOT[b.sens])} de ${b.annee}`, classes: classes.map((c) => ({ couleur: c.couleur, libelle: c.libelle })) };
  return {
    couleurs,
    textes,
    villes: [b.plus, ...(b.zone ? [b.zone] : [])].map(ville),
    legende,
    // Du moins marqué au plus marqué : le plus chaud (ou le plus froid) de France apparaît en dernier.
    ordre: [...b.liste].reverse().map((l) => l.dep),
    encart: true,
    large: true,
  };
}
