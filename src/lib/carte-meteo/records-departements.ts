/**
 * « Records par département » : la température la plus haute (ou la plus basse) jamais mesurée dans chaque département, tirée des
 * douze palmarès mensuels préparés chaque matin sur le VPS (toutes les stations de Météo-France, valeurs douteuses ou isolées écartées),
 * sur la carte de France par département.
 */
import { aLieu, nombre, typographieFr } from './affiche-textes';
import type { CarteDepartements, LegendeCarte, VilleCarte } from './carte-departements-dessin';
import { DEPARTEMENTS_FR } from './departements-fr';
import type { CasesClimat, TonClimat } from './fiche-climat';
import { dansLieu } from './liste';
import { ALTITUDE_MAX, datePalmares, type RecordDepartement, type SensPalmares } from './palmares';
import { distanceKm } from './radar';
import { surZone } from './texte-voix';

export interface ReponseRecordsDepartements {
  /** Dernier jour des fichiers officiels (AAAA-MM-JJ). */
  fin: string;
  alt: number;
  depuis: number;
  x: Record<string, RecordDepartement>;
  n: Record<string, RecordDepartement>;
}

/** Réglages de la carte : sens, altitude au plus, première année, et la zone de travail (son département ou sa région est mis en avant). */
export interface OptionsRecords {
  sens: SensPalmares;
  alt: number;
  depuis: number;
  /** Départements de la zone (vide : la France). */
  zone: string[];
  /** Nom de la zone (« Pyrénées-Orientales », « Occitanie »), vide pour la France. */
  nomZone: string;
}

type Communes = Record<string, [nom: string, lat: number, lon: number, alt: number][]>;

/* ---------- Noms des stations ---------- */

/** Stations célèbres dont la commune a changé de nom, sites sans commune du même nom, noms trop abrégés (clé : « département|nom »). */
const NOMS_CONNUS: Record<string, string> = {
  verargues: 'Vérargues', 'saint mars la jail': 'Saint-Mars-la-Jaille', superbagneres: 'Superbagnères', beille: 'Plateau de Beille',
  valleraugue: 'Valleraugue', 'mont aigoual': 'Mont Aigoual', '92|fontenay': 'Fontenay-aux-Roses', '40|aire': 'Aire-sur-l’Adour',
  '18|saint amand': 'Saint-Amand-Montrond', 'chalmazel ra': 'Chalmazel', 'oderen vallee': 'Oderen', 'gavarnie especieres': 'Gavarnie',
  '75|luxembourg': 'Paris-Luxembourg', '75|longchamp': 'Paris-Longchamp',
};
const PETITS = new Set(['de', 'du', 'des', 'la', 'le', 'les', 'l', 'd', 'sur', 'sous', 'en', 'et', 'les', 'lez', 'au', 'aux', 'a']);
/** Sigles et mots techniques écrits après le nom du lieu (« JOUE-LES-TOURS OB », « AIRE CNES », « FEURS SMMA », « ST SEGAL S A »). */
const SUFFIXES = /^(s|a|sa|sapc|aero|en|mf|pc|gend|clim|jos|radome|sata|edf|nivose|nivo|ob|inrae|inra|cnes|smma|man|cen|onf|ec|bourg|village)$/;
const sansAccents = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const motsDe = (s: string) => sansAccents(s).replace(/[^a-z0-9]+/g, ' ').trim().replace(/\bst\b/g, 'saint').replace(/\bste\b/g, 'sainte').split(' ').filter(Boolean);
const motsUtiles = (s: string) => motsDe(s).filter((m) => !PETITS.has(m));
/**
 * Le mot `a` de la station est le mot `b` de la commune : le même, ou abrégé en trois lettres au plus (« mx » pour « montceaux »,
 * « m » pour « marne »), ou coupé en fin de nom quand Météo-France a tronqué le nom (« MARSAC-EN-LIVRA », « FONTAINE FRANC »). « Saint-Maur » n'est donc
 * pas « Saint-Maurice ».
 */
const abrege = (a: string, b: string, coupe: boolean) => {
  if (a === b || (coupe && b.startsWith(a))) return true;
  if (a.length > 3 || a[0] !== b[0]) return false;
  let j = 1;
  for (const c of a.slice(1)) {
    j = b.indexOf(c, j) + 1;
    if (!j) return false;
  }
  return true;
};

/**
 * Nom d'une station de record pour l'affiche : la commune dont elle porte le nom abrégé (« Essey-et-Maize. » → « Essey-et-Maizerais »,
 * « Vitry/loire » → « Vitry-sur-Loire »), sinon son nom sans sigle, avec les accents des communes du département (« Vannes-Séné »).
 * Le lieu-dit entre parenthèses est laissé de côté (« Val Cenis (La Berche) » → « Val-Cenis »).
 */
export function nomRecord(r: Pick<RecordDepartement, 'nom' | 'dep' | 'lat' | 'lon'> & { brut?: string }, communes: Communes | null): string {
  const base = r.nom.replace(/\s*\([^)]*\)\s*$/, '').trim() || r.nom;
  let mots = motsDe(base);
  while (mots.length > 1 && SUFFIXES.test(mots[mots.length - 1])) mots = mots.slice(0, -1);
  const cle = mots.join(' ');
  const connu = NOMS_CONNUS[`${r.dep}|${cle}`] ?? NOMS_CONNUS[cle];
  if (connu) return connu;
  const liste = communes?.[r.dep] ?? [];
  const utiles = mots.filter((m) => !PETITS.has(m));
  // Nom coupé par Météo-France : 14 ou 15 lettres, ou un point final.
  const brut = (r.brut ?? r.nom).trim();
  const coupe = brut.length >= 14 || brut.endsWith('.');
  let choix: string | null = null;
  let plusPres = 25;
  for (const [nom, lat, lon] of liste) {
    const m = motsUtiles(nom);
    if (m.length !== utiles.length || !utiles.every((x, i) => abrege(x, m[i], coupe && i === utiles.length - 1))) continue;
    const d = distanceKm(r.lat, r.lon, lat, lon);
    if (d < plusPres) [plusPres, choix] = [d, nom];
  }
  if (choix) return choix;
  // Le nom de la station, coupé de ses sigles, avec les accents des communes voisines.
  let garde = base.trim().replace(/[.\s]+$/, '');
  for (let m = garde.match(/^(.*\S)[\s\-_/]+([^\s\-_/]+)$/); m && SUFFIXES.test(sansAccents(m[2])); m = garde.match(/^(.*\S)[\s\-_/]+([^\s\-_/]+)$/)) garde = m[1];
  const accents = new Map(liste.flatMap(([nom]) => nom.split(/[\s'’-]+/)).filter((m) => m.length >= 4).map((m) => [sansAccents(m), m]));
  return garde.replace(/\p{L}{4,}/gu, (mot) => {
    const a = accents.get(sansAccents(mot));
    return a ? mot[0] + a.slice(1).toLowerCase() : mot;
  });
}

/* ---------- Classes et couleurs ---------- */

/** Du moins au plus marqué : une seule teinte, du clair au foncé. */
const RAMPES: Record<SensPalmares, string[]> = {
  x: ['#fde4c8', '#fbbf86', '#f69550', '#e4652a', '#bf3b1a', '#8a1c10'],
  n: ['#e4eef8', '#b5d0ea', '#7fb0db', '#4a8bc8', '#2464a8', '#0d3b7a'],
};
/** Habillage « Bleu nuit » : les records les plus marqués en clair (glace, orange vif), pour ne pas se fondre dans le fond. */
const RAMPES_SOMBRE: Record<SensPalmares, string[]> = {
  x: ['#7a2614', '#a8331a', '#d2481f', '#f0702c', '#f8a15a', '#fdd595'],
  n: ['#1d4a86', '#2b66ad', '#4a8ad2', '#7db6eb', '#b4dcf8', '#e8f5fe'],
};
const PAS = [0.5, 1, 2, 2.5, 5, 10];
export interface ClasseRecord {
  /** Intensité (valeur pour la chaleur, son opposé pour le froid) : de `min` inclus à `max` exclu. */
  min: number;
  max: number;
  couleur: string;
  libelle: string;
}
const deg = (v: number) => `${String(v).replace('.', ',').replace('-', '−')}°C`;

/** Classes arrondies : les valeurs du milieu (10 % à 90 %) en quatre classes au plus, puis une classe ouverte de chaque côté, si elle sert. */
export function classesRecords(valeurs: number[], sens: SensPalmares, sombre = false): ClasseRecord[] {
  const signe = sens === 'x' ? 1 : -1;
  const w = valeurs.map((v) => signe * v).sort((a, b) => a - b);
  if (!w.length) return [];
  const q = (p: number) => w[Math.min(w.length - 1, Math.max(0, Math.round(p * (w.length - 1))))];
  let pas = PAS[PAS.length - 1];
  let bas = 0;
  let haut = 0;
  for (const p of PAS) {
    bas = Math.floor(q(0.1) / p) * p;
    haut = Math.ceil(q(0.9) / p) * p;
    if (haut === bas) haut = bas + p;
    if ((haut - bas) / p <= 4) {
      pas = p;
      break;
    }
  }
  const bornes: number[] = [];
  for (let b = bas; b <= haut + 1e-9; b += pas) bornes.push(Math.round(b * 10) / 10);
  const brutes: Omit<ClasseRecord, 'couleur'>[] = [];
  // En valeurs : pour le froid, l'intensité 20 est −20°C.
  const v = (i: number) => signe * i;
  if (w[0] < bornes[0]) brutes.push({ min: -Infinity, max: bornes[0], libelle: sens === 'x' ? `moins de ${deg(v(bornes[0]))}` : `au-dessus de ${deg(v(bornes[0]))}` });
  for (let k = 0; k < bornes.length - 1; k++) brutes.push({ min: bornes[k], max: bornes[k + 1], libelle: `${deg(v(bornes[k])).replace('°C', '')} à ${deg(v(bornes[k + 1]))}` });
  if (w[w.length - 1] >= bornes[bornes.length - 1]) brutes.push({ min: bornes[bornes.length - 1], max: Infinity, libelle: sens === 'x' ? `${deg(v(bornes[bornes.length - 1]))} et plus` : `${deg(v(bornes[bornes.length - 1]))} et moins` });
  const utiles = brutes.filter((c) => w.some((x) => x >= c.min && x < c.max));
  const rampe = (sombre ? RAMPES_SOMBRE : RAMPES)[sens];
  // Teintes réparties sur la rampe, la plus foncée pour les records les plus marqués ; la plus pâle, trop proche de la mer,
  // ne sert qu'à partir de six classes.
  const debut = utiles.length >= rampe.length ? 0 : 1;
  return utiles.map((c, i) => ({ ...c, couleur: rampe[utiles.length === 1 ? rampe.length - 1 : Math.round(debut + (i * (rampe.length - 1 - debut)) / (utiles.length - 1))] }));
}
export const classeRecord = (classes: ClasseRecord[], v: number, sens: SensPalmares) => {
  const w = (sens === 'x' ? 1 : -1) * v;
  return classes.find((c) => w >= c.min && w < c.max) ?? classes[classes.length - 1];
};

/* ---------- Lecture des records ---------- */

export interface BilanRecords {
  sens: SensPalmares;
  /** Records triés du plus marqué au moins marqué. */
  liste: RecordDepartement[];
  plus: RecordDepartement;
  moins: RecordDepartement;
  /** Record le plus marqué de la zone, s'il n'est pas celui de la France. */
  zone: RecordDepartement | null;
  /** Année la plus souvent citée et nombre de départements. */
  annee: { an: string; nb: number };
  /** Records de la dernière année des fichiers. */
  recents: { an: string; nb: number };
  reglagesParDefaut: boolean;
}

export function bilanRecords(r: ReponseRecordsDepartements, o: OptionsRecords): BilanRecords | null {
  const signe = o.sens === 'x' ? 1 : -1;
  const liste = Object.values(r[o.sens]).sort((a, b) => signe * (b.v - a.v) || a.jour.localeCompare(b.jour));
  if (!liste.length) return null;
  const parAn = new Map<string, number>();
  for (const l of liste) parAn.set(l.jour.slice(0, 4), (parAn.get(l.jour.slice(0, 4)) ?? 0) + 1);
  const [an, nb] = [...parAn].sort((a, b) => b[1] - a[1] || b[0].localeCompare(a[0]))[0];
  const dernier = r.fin.slice(0, 4);
  const dansZone = o.zone.length ? liste.filter((l) => o.zone.includes(l.dep)) : [];
  return {
    sens: o.sens,
    liste,
    plus: liste[0],
    moins: liste[liste.length - 1],
    zone: dansZone[0] && dansZone[0] !== liste[0] ? dansZone[0] : null,
    annee: { an, nb },
    recents: { an: dernier, nb: parAn.get(dernier) ?? 0 },
    reglagesParDefaut: o.alt >= ALTITUDE_MAX && !o.depuis,
  };
}

/* ---------- Textes ---------- */

const nomDep = (code: string) => DEPARTEMENTS_FR[code] ?? code;
/** « dans le Doubs », « en Haute-Savoie », « dans les Pyrénées-Orientales ». */
export const dansDepartement = (code: string) => dansLieu(surZone(nomDep(code)));
export const degRecord = (v: number) => `${nombre(v)}°C`;
const quoi = (s: SensPalmares) => (s === 'x' ? 'de chaleur' : 'de froid');
const reglages = (o: Pick<OptionsRecords, 'alt' | 'depuis'>) => [o.depuis ? `depuis ${o.depuis}` : '', o.alt < ALTITUDE_MAX ? `stations à ${o.alt.toLocaleString('fr-FR')} m au plus` : ''].filter(Boolean);

export function titreRecords(b: BilanRecords, o: OptionsRecords, nom: (r: RecordDepartement) => string): string {
  const periode = o.depuis ? ` depuis ${o.depuis}` : '';
  return typographieFr(`Records ${quoi(b.sens)} par département${periode} : ${degRecord(b.plus.v)} ${aLieu(nom(b.plus))} (${nomDep(b.plus.dep)}) en ${b.plus.jour.slice(0, 4)}`);
}

/** Le record du département de la zone n'y est pas : la troisième case et l'étiquette sur la carte le donnent déjà. */
export function sousRecords(b: BilanRecords, o: OptionsRecords): string {
  const mesure = b.sens === 'x' ? 'La température la plus haute' : 'La température la plus basse';
  const filtres = reglages(o);
  return typographieFr(`${mesure} jamais mesurée dans chaque département, toutes stations Météo-France${filtres.length ? `, ${filtres.join(', ')}` : ', sommets de plus de 2 200 m à part'}.`);
}

export const sourceRecords = (r: Pick<ReponseRecordsDepartements, 'fin'>) =>
  typographieFr(`Source : Météo-France, relevés quotidiens de toutes les stations, ouvertes ou fermées, jusqu’au ${datePalmares(r.fin)}. Valeurs douteuses ou isolées écartées.`);

export function casesRecords(b: BilanRecords, nom: (r: RecordDepartement) => string): CasesClimat {
  const ton: TonClimat = b.sens === 'x' ? 'chaleur' : 'gel';
  const ligne = (r: RecordDepartement) => `${nom(r)} (${nomDep(r.dep)}), ${datePalmares(r.jour)}`;
  const troisieme = b.zone
    ? { nom: nomDep(b.zone.dep), valeur: degRecord(b.zone.v), detail: `${nom(b.zone)}, ${datePalmares(b.zone.jour)}`, ton }
    : { nom: b.sens === 'x' ? 'Le record le moins élevé' : 'Le record le moins froid', valeur: degRecord(b.moins.v), detail: ligne(b.moins), ton };
  return {
    annee: [
      { nom: b.reglagesParDefaut ? 'Record de France' : 'Le plus marqué de la carte', valeur: degRecord(b.plus.v), detail: ligne(b.plus), ton },
      { nom: 'L’année la plus citée', valeur: b.annee.an, detail: `${b.annee.nb} département${b.annee.nb > 1 ? 's' : ''} sur ${b.liste.length}`, ton },
      troisieme,
    ],
    jours: [],
    records: [],
  };
}

export function texteRecords(b: BilanRecords, o: OptionsRecords, nom: (r: RecordDepartement) => string, source: string): string {
  const icone = b.sens === 'x' ? '🔥' : '❄️';
  const ou = (r: RecordDepartement) => `${degRecord(r.v)} ${aLieu(nom(r))} (${nomDep(r.dep)}), le ${datePalmares(r.jour)}`;
  const filtres = reglages(o);
  return typographieFr([
    `${icone} Records ${quoi(b.sens)} par département${filtres.length ? ` (${filtres.join(', ')})` : ''}`,
    `🏆 ${ou(b.plus)}${b.reglagesParDefaut ? ' : le record de France.' : '.'}`,
    `📅 ${b.annee.an} est l’année la plus citée : ${b.annee.nb} département${b.annee.nb > 1 ? 's y ont' : ' y a'} leur record.`,
    b.recents.an !== b.annee.an && b.recents.nb >= 2 ? `🆕 ${b.recents.nb} départements ont battu leur record en ${b.recents.an}.` : '',
    b.zone ? `📍 ${maj(dansDepartement(b.zone.dep))} : ${degRecord(b.zone.v)} ${aLieu(nom(b.zone))}, le ${datePalmares(b.zone.jour)}.` : '',
    `${b.sens === 'x' ? '🌡️ Le record le moins élevé' : '🌡️ Le record le moins froid'} : ${ou(b.moins)}.`,
    source,
  ].filter(Boolean).join('\n\n'));
}
const maj = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/* ---------- Carte ---------- */

export function carteRecords(b: BilanRecords, nom: (r: RecordDepartement) => string, sombre = false): CarteDepartements {
  const classes = classesRecords(b.liste.map((l) => l.v), b.sens, sombre);
  const couleurs: Record<string, string> = {};
  const textes: Record<string, string> = {};
  for (const l of b.liste) {
    couleurs[l.dep] = classeRecord(classes, l.v, b.sens).couleur;
    textes[l.dep] = nombre(l.v);
  }
  const ville = (r: RecordDepartement): VilleCarte => ({ nom: nom(r), lat: r.lat, lon: r.lon, valeur: degRecord(r.v), detail: datePalmares(r.jour) });
  const legende: LegendeCarte = { type: 'classes', titre: b.sens === 'x' ? 'Record absolu de chaleur' : 'Record absolu de froid', classes: classes.map((c) => ({ couleur: c.couleur, libelle: c.libelle })) };
  return {
    couleurs,
    textes,
    villes: [b.plus, ...(b.zone ? [b.zone] : [])].map(ville),
    legende,
    // Du moins marqué au plus marqué : le record de France apparaît en dernier.
    ordre: [...b.liste].reverse().map((l) => l.dep),
    encart: true,
    large: true,
  };
}
