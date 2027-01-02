import { compterMots, longueurTitreCorrecte, type Propositions } from './affiche-textes';
import type { Verification } from './affiche-controle';
import type { ReleveTemperature } from './obs-temperature';
import { ligneExtremes, pourcentSigne } from './pluie-normale';
import { joursEntre } from './pluie-totale';

/**
 * Affiche « Sécheresse des sols » (Actu, Studio Presse) : indice d'humidité des sols (SWI) de chaque maille SIM de Météo-France (8 km), un jour
 * donné, comparé à la même date des autres années depuis 1959. Partagé par le serveur et l'affiche.
 *
 * L'indice est écrit en % : 0 % quand les plantes ne trouvent plus d'eau, 100 % quand le sol retient toute l'eau qu'il peut garder ; au-delà, il
 * est gorgé d'eau.
 */
export interface MaillesSols {
  /** Centre de la maille : Lambert II étendu (hm). */
  x: number[];
  y: number[];
  /** Départements que touche la maille, séparés par une espace. */
  deps: string[];
  /** Indice du jour et sa normale 1991-2020 à la même date (millièmes). */
  valeur: number[];
  normale: number[];
  /** Nombre d'autres années au moins aussi sèches, et au moins aussi humides, à la même date. */
  secs: number[];
  humides: number[];
  /** Les mêmes, parmi les années de la normale seulement (absents d'une réponse plus ancienne, gardée par le navigateur). */
  secsNormale?: number[];
  humidesNormale?: number[];
}
export interface RapportSols {
  /** Jour de la carte, et jours disponibles (AAAA-MM-JJ). */
  jour: string;
  min: string;
  max: string;
  /** Années comparées : la première et leur nombre, celle de la carte comprise. */
  premiere: number;
  annees: number;
  mailles: MaillesSols;
  /** Moyenne de chaque année à la même date (millièmes), par groupe de mailles des mêmes départements. */
  groupes: { deps: string; n: number; moyennes: number[] }[];
  /** Rang, dans `moyennes`, de l'année de la carte. */
  rang: number;
  /** Années de la normale, et nombre d'années comparées (sans celle de la carte, si elle en fait partie). */
  periodeNormale?: { debut: number; fin: number; annees: number };
}

export const VUES_SOLS = [
  { id: 'humidite', nom: 'Humidité', legende: 'HUMIDITÉ DES SOLS' },
  { id: 'ecart', nom: 'Écart à la normale', legende: 'SOLS : ÉCART À LA NORMALE' },
  { id: 'classes', nom: 'Plus sec ou plus humide que la normale', legende: 'SEC OU HUMIDE POUR LA SAISON' },
  { id: 'rarete', nom: 'Rareté et records', legende: 'DU PLUS SEC AU PLUS HUMIDE' },
] as const;
export type VueSols = (typeof VUES_SOLS)[number]['id'];

/** Au-dessous (millièmes), le sol est toujours presque sec à cette date : un pourcentage d'écart n'aurait pas de sens. */
export const NORMALE_SOLS_MIN = 100;

/** Indice en % : jamais négatif. */
export const humidite = (indice: number) => Math.max(0, Math.round(indice / 10));
export const ecartSols = (valeur: number, normale: number): number | null => (normale < NORMALE_SOLS_MIN ? null : Math.round((Math.max(0, valeur) / normale - 1) * 100));
/**
 * Place parmi toutes les années, de 0 (jamais aussi sec) à 100 (jamais aussi humide) : position du rang au milieu de sa case. À égalité avec
 * une autre année, le rang le moins remarquable est gardé.
 */
export function place(secs: number, humides: number, annees: number): number {
  const sec = secs <= humides;
  const p = ((sec ? secs : humides) + 0.5) * (100 / annees);
  return sec ? Math.min(50, p) : Math.max(50, 100 - p);
}

/**
 * Classes du bulletin de situation hydrologique de Météo-France, de la plus sèche à la plus humide : un sol aussi sec (ou aussi humide) ne revient,
 * à cette date, qu'une année sur 5 au plus (« plus sec que la normale »), sur 10 (« inhabituellement »), sur 25 (« exceptionnellement »).
 */
export const CLASSES_SOLS = ['exceptionnellement sec', 'inhabituellement sec', 'plus sec que la normale', 'proche de la normale', 'plus humide que la normale', 'inhabituellement humide', 'exceptionnellement humide'] as const;
/** Une année sur 5, sur 10, sur 25 : plus sec (ou plus humide) que la normale, inhabituellement, exceptionnellement. */
export const RETOURS_SOLS = [5, 10, 25] as const;
/** Classe d'une place parmi les années (0 à 100) : 0, exceptionnellement sec ; 3, proche de la normale ; 6, exceptionnellement humide. */
export function classeSols(v: number): number {
  const f = Math.min(v, 100 - v) / 100;
  const cran = RETOURS_SOLS.filter((t) => f <= 1 / t).length;
  return v < 50 ? 3 - cran : 3 + cran;
}
/** Place du jour parmi les années de la normale (0 à 100, comme `place`) ; nulle si la réponse ne la donne pas. */
export function placeNormaleSols(m: MaillesSols, i: number, anneesNormale: number | undefined): number | null {
  return m.secsNormale && m.humidesNormale && anneesNormale ? place(m.secsNormale[i], m.humidesNormale[i], anneesNormale + 1) : null;
}

/** Valeur de la maille `i` dans la vue choisie ; nulle si elle n'a pas de sens. `anneesNormale` : pour les classes de Météo-France. */
export function valeurSols(vue: VueSols, m: MaillesSols, i: number, annees: number, anneesNormale?: number): number | null {
  if (vue === 'humidite') return humidite(m.valeur[i]);
  if (vue === 'ecart') return ecartSols(m.valeur[i], m.normale[i]);
  if (vue === 'classes') return placeNormaleSols(m, i, anneesNormale);
  return place(m.secs[i], m.humides[i], annees);
}

const ordinal = (n: number) => (n === 1 ? '1er' : `${n}e`);
/** Écriture d'une valeur de l'affiche : le nombre et son unité, ou le rang en toutes lettres (« 4e », « plus sec »). */
export function ecrireSols(vue: VueSols, v: number, annees: number): [string, string] {
  if (vue === 'humidite') return [String(v), '%'];
  if (vue === 'ecart') return [pourcentSigne(v), '%'];
  if (vue === 'classes') {
    const c = classeSols(v);
    return c === 3 ? ['normal', ''] : [`1/${RETOURS_SOLS[Math.abs(c - 3) - 1]}`, c < 3 ? 'sec' : 'humide'];
  }
  const rang = Math.round((Math.min(v, 100 - v) * annees) / 100 + 0.5);
  if (rang === 1) return ['record', v < 50 ? 'sec' : 'humide'];
  if (v > 20 && v < 80) return ['habituel', ''];
  return [ordinal(rang), v < 50 ? 'plus sec' : 'plus humide'];
}

export interface BilanSols {
  /** Humidité moyenne de la zone et sa normale (%), écart à la normale (%). */
  valeur: number;
  normale: number;
  ecart: number | null;
  /** Place de la zone parmi toutes les années : 1 = la plus sèche, 1 = la plus humide. */
  rangSec: number;
  rangHumide: number;
  /** Part de la zone (%) au niveau d'une année sur dix ou plus rare, et part jamais vue, du côté le plus fréquent. */
  sens: 'sec' | 'humide';
  rares: number;
  records: number;
  /** Part de la zone (%) dans chaque classe de Météo-France, de l'exceptionnellement sec à l'exceptionnellement humide ; nulle sans la normale. */
  classes?: number[] | null;
}
/** Bilan de la zone : toutes les mailles qui touchent ses départements (tous : France). */
export function bilanSols(r: RapportSols, departements: Set<string> | null): BilanSols | null {
  const dedans = (deps: string) => !!deps && (!departements || deps.split(' ').some((d) => departements.has(d)));
  const moyennes = new Array<number>(r.annees).fill(0);
  let n = 0;
  for (const g of r.groupes) {
    if (!dedans(g.deps)) continue;
    n += g.n;
    for (let a = 0; a < r.annees; a++) moyennes[a] += g.moyennes[a] * g.n;
  }
  if (!n) return null;
  let normale = 0;
  let nb = 0;
  const [sec, humide] = [{ rares: 0, records: 0 }, { rares: 0, records: 0 }];
  const { mailles: m } = r;
  const parts = new Array<number>(CLASSES_SOLS.length).fill(0);
  for (let i = 0; i < m.x.length; i++) {
    if (!dedans(m.deps[i])) continue;
    normale += m.normale[i];
    nb++;
    const p = place(m.secs[i], m.humides[i], r.annees);
    const cote = p < 50 ? sec : humide;
    if (p < 10 || p > 90) cote.rares++;
    if (ecrireSols('rarete', p, r.annees)[0] === 'record') cote.records++;
    const pn = placeNormaleSols(m, i, r.periodeNormale?.annees);
    if (pn != null) parts[classeSols(pn)]++;
  }
  const v = moyennes[r.rang];
  const cote = sec.rares >= humide.rares ? sec : humide;
  return {
    valeur: humidite(v / n),
    normale: humidite(normale / nb),
    ecart: ecartSols(v / n, normale / nb),
    rangSec: 1 + moyennes.filter((x, a) => a !== r.rang && x <= v).length,
    rangHumide: 1 + moyennes.filter((x, a) => a !== r.rang && x >= v).length,
    sens: cote === sec ? 'sec' : 'humide',
    rares: Math.round((cote.rares / nb) * 100),
    records: Math.round((cote.records / nb) * 100),
    classes: parts.some((x) => x) ? parts.map((x) => (x / nb) * 100) : null,
  };
}

/** Part en %, au dixième (« 35,7 »). */
export const pourcentDixieme = (x: number) => (Math.round(x * 10) / 10).toLocaleString('fr-FR', { maximumFractionDigits: 1 });
/**
 * Classes de Météo-France dans la zone : parts plus sèche et plus humide que la normale (%), et côté mis en avant. Une année sur cinq étant par
 * définition plus sèche que la normale, une part sous 20 % n'a rien d'inhabituel : la zone est alors dite proche de la normale.
 */
export function partsSols(b: BilanSols): { secs: number; humides: number; normale: number; sens: 'sec' | 'humide' | 'normale'; chiffre: string } | null {
  if (!b.classes) return null;
  const [secs, humides] = [b.classes.slice(0, 3), b.classes.slice(4)].map((x) => x.reduce((s, y) => s + y, 0));
  const normale = b.classes[3];
  const sens = Math.max(secs, humides) < 20 ? 'normale' : secs >= humides ? 'sec' : 'humide';
  return { secs, humides, normale, sens, chiffre: `${pourcentDixieme(sens === 'normale' ? normale : sens === 'sec' ? secs : humides)} %` };
}
/** Texte à publier : parts plus sèche et plus humide que la normale (classes de Météo-France), ou rien. */
export function resumeClassesSols(b: BilanSols): string {
  const s = partsSols(b);
  return s ? `${pourcentDixieme(s.secs)} % du territoire plus sec que la normale (classes de Météo-France), ${pourcentDixieme(s.humides)} % plus humide` : '';
}
/** Sols plutôt secs (couleur du surlignage, ordre des textes) : d'après les classes de Météo-France dans cette vue, sinon la place de la zone. */
export function solsSecs(vue: VueSols, b: BilanSols | null): boolean {
  const s = vue === 'classes' && b ? partsSols(b) : null;
  return s ? s.secs >= s.humides : !b || b.rangSec <= b.rangHumide;
}

const enLettres = (iso: string, semaine: boolean) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString('fr-FR', { ...(semaine ? { weekday: 'long', year: 'numeric' } : {}), day: 'numeric', month: 'long', timeZone: 'UTC' }).replace(/(^| )1(?= )/, '$11er');
/** « mardi 22 décembre 2026 ». */
export const jourSols = (iso: string) => enLettres(iso, true);
/** « 22 DÉC. 2026 » : pastille de l'affiche. */
export const dateSols = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).replace(/(^|[^\d])1 (?=janv|févr|mars|avr|mai|juin|juil|août|sept|oct|nov|déc)/i, '$11er ').toUpperCase();

/** « 4e année la plus sèche à cette date depuis 1959 » ; vide dans la moitié du milieu. */
export function phraseRang(b: BilanSols, r: Pick<RapportSols, 'annees' | 'premiere'>): string {
  const sec = b.rangSec <= b.rangHumide;
  const rang = sec ? b.rangSec : b.rangHumide;
  if (rang > r.annees / 4) return '';
  return `${rang === 1 ? '' : `${ordinal(rang)} `}année la plus ${sec ? 'sèche' : 'humide'} à cette date depuis ${r.premiere}`;
}

/** Titre : ce que montre la zone, son chiffre, puis la ville la plus sèche et la plus humide (ou la part du territoire concernée). */
export function propositionsSols(r: RapportSols, vue: VueSols, b: BilanSols | null, lieux: ReleveTemperature[], lieu: string, avecDep: boolean): Propositions | null {
  if (!b || !lieux.length) return null;
  // « sur les Pyrénées-Orientales » se dit d'une pluie ; des sols sont « dans » un département.
  const ou = lieu === 'en France' ? '' : ` ${avecDep ? lieu : lieu.replace(/^sur (?=l)/, 'dans ')}`;
  const jour = `Le ${enLettres(r.jour, false)} ${r.jour.slice(0, 4)}`;
  if (vue === 'classes') {
    const s = partsSols(b);
    if (!s || !r.periodeNormale) return null;
    const [mot, autre, partAutre] = s.sens === 'humide' ? ['humides', 'secs', s.secs] : ['secs', 'humides', s.humides];
    const [exceptionnel, inhabituel] = s.sens === 'humide' ? [b.classes![6], b.classes![5]] : [b.classes![0], b.classes![1]];
    const lignes = s.sens === 'normale'
      ? [`Humidité des sols proche de la normale${ou}`, `Sur [${s.chiffre}] du territoire`, `Plus secs : ${pourcentDixieme(s.secs)} %, plus humides : ${pourcentDixieme(s.humides)} %`]
      : [
          `[${s.chiffre}] des sols plus ${mot} que la normale${ou}`,
          ...(exceptionnel >= 0.05
            ? [`Dont [${pourcentDixieme(exceptionnel)} %] exceptionnellement ${mot} (1 an sur 25)`]
            : inhabituel >= 0.05
              ? [`Dont [${pourcentDixieme(inhabituel)} %] inhabituellement ${mot} (1 an sur 10)`]
              : []),
          ...(partAutre >= 0.05 ? [`Plus ${autre} que la normale : ${pourcentDixieme(partAutre)} %`] : []),
        ];
    const p = { titre: lignes.join('\n'), sous: `${jour}, comparé à la même date de ${r.periodeNormale.debut} à ${r.periodeNormale.fin}` };
    return { observees: p, presse: p, reseaux: p, institutionnel: p, choix: 'observees', raison: 'la part du territoire plus sèche ou plus humide que la normale, avec les classes de Météo-France' };
  }
  const sec = b.rangSec <= b.rangHumide;
  const rang = sec ? b.rangSec : b.rangHumide;
  const mot = sec ? 'secs' : 'humides';
  const quoi = rang === 1
    ? `Sols jamais aussi ${mot} à cette date${ou}`
    : rang <= r.annees / 10
      ? `Sols très ${mot} pour la saison${ou}`
      : (b.ecart ?? 0) <= -10
        ? `Sols plus secs que la normale${ou}`
        : (b.ecart ?? 0) >= 10
          ? `Sols plus humides que la normale${ou}`
          : `Humidité des sols proche de la normale${ou}`;
  const tri = [...lieux].sort((x, y) => x.v - y.v);
  const [min, max] = [tri[0], tri[tri.length - 1]];
  const extremes = max.v > min.v ? [ligneExtremes(min, max, (v) => ecrireSols(vue, v, r.annees).join(' ').trim(), avecDep)] : [];
  const phrase = phraseRang(b, r);
  const lignes = vue === 'humidite'
    ? [`Humidité moyenne : [${b.valeur} %] (normale : ${b.normale} %)`, ...extremes]
    : vue === 'ecart' && b.ecart != null
      ? [`En moyenne : [${pourcentSigne(b.ecart)} %], ${b.valeur} % d’humidité au lieu de ${b.normale} %`, ...extremes]
      : [
          `[${b.rares} %] du territoire très ${b.sens} (1 an sur 10 au plus)`,
          ...(b.records ? [`Dont [${b.records} %] jamais aussi ${b.sens} à cette date`] : []),
        ];
  const p = {
    titre: [quoi, ...lignes].join('\n'),
    sous: phrase && rang > 1 ? `${jour} : ${phrase}` : `${jour}, comparé à la même date depuis ${r.premiere}`,
  };
  return { observees: p, presse: p, reseaux: p, institutionnel: p, choix: 'observees', raison: 'l’état des sols de toute la zone, puis les villes la plus sèche et la plus humide' };
}

/** Contrôle des données et des textes de l'affiche : mêmes catégories et mêmes points que les autres (rigueur 30, qualité éditoriale 15). */
export function verifierSols(e: { rapport: RapportSols; vue: VueSols; bilan: BilanSols | null; titre: string; sous: string; pied: string; saisi: boolean; maintenant: number }): Verification[] {
  const { rapport: r, bilan: b, vue } = e;
  const titre = e.titre.replace(/[[\]]/g, '');
  const retard = joursEntre(r.max, new Date(e.maintenant).toISOString().slice(0, 10));
  const chiffre = !b ? null : vue === 'humidite' ? `${b.valeur} %` : vue === 'ecart' && b.ecart != null ? `${pourcentSigne(b.ecart)} %` : vue === 'classes' ? (partsSols(b)?.chiffre ?? null) : `${b.rares} %`;
  const dansTitre = !!chiffre && titre.replace(/[\u00a0\u202f]/g, ' ').includes(chiffre);
  const mots = (s: string) => new Set(s.toLowerCase().split(/[^\p{L}]+/u).filter((m) => m.length > 4));
  const [a, c] = [mots(titre), [...mots(e.sous)]];
  // « à cette date », dans les deux textes, n'est pas une redite.
  a.delete('cette');
  const repetes = c.length ? c.filter((m) => a.has(m)).length / c.length : 0;
  return [
    r.jour === r.max
      ? { categorie: 'meteo', libelle: 'Données récentes', points: 5, obtenus: retard <= 4 ? 5 : retard <= 8 ? 2 : 0, detail: `dernier jour connu : ${r.max.slice(8)}/${r.max.slice(5, 7)}` }
      : { categorie: 'meteo', libelle: 'Jour passé, choisi à la main', points: 5, obtenus: 5, detail: jourSols(r.jour) },
    { categorie: 'meteo', libelle: 'Toute la France couverte', points: 4, obtenus: r.mailles.x.length >= 9000 ? 4 : 0, detail: `${r.mailles.x.length} carrés de 8 km` },
    { categorie: 'meteo', libelle: 'Assez d’années pour comparer', points: 3, obtenus: r.annees >= 30 ? 3 : 0, detail: `${r.annees} années` },
    { categorie: 'meteo', libelle: 'Titre cohérent avec les données', points: 10, obtenus: dansTitre ? 10 : e.saisi ? 5 : 0, detail: dansTitre ? undefined : `le chiffre de la zone (${chiffre ?? 'non calculable'}) n’est pas dans le titre`, bloque: dansTitre || e.saisi ? undefined : 'Le titre ne donne pas le chiffre de la zone.' },
    { categorie: 'meteo', libelle: 'Unité de mesure (%)', points: 3, obtenus: 3 },
    { categorie: 'meteo', libelle: 'Date et comparaison expliquées', points: 3, obtenus: /(19|20)\d\d/.test(e.sous) ? 3 : 0 },
    { categorie: 'meteo', libelle: 'Source citée', points: 2, obtenus: /météo-france/i.test(e.pied) ? 2 : 0 },
    { categorie: 'editorial', libelle: 'Titre court (5 à 12 mots, ou par ligne)', points: 3, obtenus: longueurTitreCorrecte(titre) ? 3 : 0, detail: `${compterMots(titre)} mots` },
    { categorie: 'editorial', libelle: 'Typographie française', points: 4, obtenus: 4 },
    { categorie: 'editorial', libelle: 'Pas de répétition entre titre et sous-titre', points: 3, obtenus: repetes <= 0.34 ? 3 : 0 },
    { categorie: 'editorial', libelle: 'Sous-titre informatif', points: 3, obtenus: e.sous.trim().length >= 20 ? 3 : 0 },
    { categorie: 'editorial', libelle: 'Textes proposés d’après les données', points: 2, obtenus: e.saisi ? 0 : 2, detail: e.saisi ? 'texte saisi à la main : à relire' : undefined },
  ];
}
