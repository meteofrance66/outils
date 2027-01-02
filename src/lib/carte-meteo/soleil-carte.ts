/**
 * « Le soleil sur la carte » : quatre cartes de France par département, calculées (Astronomy Engine, horizon plat, au niveau de la mer,
 * heure de Paris) : le matin du lever le plus tardif, la durée du jour au solstice d'hiver, l'heure du coucher le jour du passage à
 * l'heure d'hiver et à l'heure d'été. Calcul pur et textes.
 */
import * as A from 'astronomy-engine';
import type { CasesClimat } from './fiche-climat';
import type { CarteDepartements, VilleCarte } from './carte-departements-dessin';
import { COORDS_DEPARTEMENTS } from './departements-coords';
import { heureSoleil, instant, paris } from './soleil-lever';
import { VILLES_REPERES } from './villes-coords';

export type ModeSoleilCarte = 'lever-tardif' | 'jour-court' | 'heure-hiver' | 'heure-ete';
export const MODES_SOLEIL_CARTE: { id: ModeSoleilCarte; libelle: string }[] = [
  { id: 'lever-tardif', libelle: 'Lever le plus tardif' },
  { id: 'jour-court', libelle: 'Jour le plus court' },
  { id: 'heure-hiver', libelle: 'Passage à l’heure d’hiver' },
  { id: 'heure-ete', libelle: 'Passage à l’heure d’été' },
];

const NOMS = ['Dunkerque', 'Lille', 'Amiens', 'Rouen', 'Brest', 'Rennes', 'Paris', 'Strasbourg', 'Nantes', 'Dijon', 'Poitiers', 'Lyon', 'Clermont-Ferrand', 'Grenoble', 'Bordeaux', 'Toulouse', 'Nice', 'Marseille', 'Perpignan', 'Ajaccio'];
export const VILLES_SOLEIL_CARTE: { nom: string; lat: number; lon: number }[] = NOMS.flatMap((nom) => {
  if (nom === 'Dunkerque') return [{ nom, lat: 51.034, lon: 2.377 }];
  const r = VILLES_REPERES.find((v) => v[0] === nom);
  return r ? [{ nom, lat: r[1], lon: r[2] }] : [];
});

const MOIS = 'janvier février mars avril mai juin juillet août septembre octobre novembre décembre'.split(' ');
const MOIS_COURTS = 'janv. févr. mars avr. mai juin juil. août sept. oct. nov. déc.'.split(' ');
const JOURS = 'dimanche lundi mardi mercredi jeudi vendredi samedi'.split(' ');
const ajoute = (jour: string, n: number) => new Date(Date.parse(`${jour}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const numero = (j: string) => (Number(j.slice(8, 10)) === 1 ? '1er' : String(Number(j.slice(8, 10))));
/** « 31 déc. », « 1er janv. » */
export const dateCourteSoleil = (j: string) => `${numero(j)} ${MOIS_COURTS[Number(j.slice(5, 7)) - 1]}`;
/** « 31 décembre » */
const dateLongue = (j: string) => `${numero(j)} ${MOIS[Number(j.slice(5, 7)) - 1]}`;
const jourSemaine = (j: string) => JOURS[new Date(`${j}T12:00:00Z`).getUTCDay()];
const majuscule = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Dernier dimanche d'un mois (1 à 12). */
export function dernierDimanche(an: number, mois: number): string {
  const d = new Date(Date.UTC(an, mois, 0, 12));
  d.setUTCDate(d.getUTCDate() - d.getUTCDay());
  return d.toISOString().slice(0, 10);
}
const solsticeHiver = (an: number) => paris(A.Seasons(an).dec_solstice.date).jour;

/** Le jour (ou la fenêtre) de la carte : la prochaine occurrence, ou celle de l'année choisie. */
export function periodeSoleil(mode: ModeSoleilCarte, aujourdhui: string, annee?: number): { jour: string; annee: number } {
  const y = Number(aujourdhui.slice(0, 4));
  const prochain = (f: (an: number) => string) => {
    if (annee) return { jour: f(annee), annee };
    const a = aujourdhui <= f(y) ? y : y + 1;
    return { jour: f(a), annee: a };
  };
  if (mode === 'heure-ete') return prochain((a) => dernierDimanche(a, 3));
  if (mode === 'heure-hiver') return prochain((a) => dernierDimanche(a, 10));
  if (mode === 'jour-court') return prochain(solsticeHiver);
  // Lever le plus tardif : l'hiver en cours jusqu'à la mi-janvier, puis le suivant (année : celle du mois de décembre).
  const a = annee ?? (Number(aujourdhui.slice(5, 7)) >= 7 || aujourdhui > `${y}-01-15` ? y : y - 1);
  return { jour: `${a}-12-31`, annee: a };
}

export interface ValeurSoleil {
  /** Ce qui colore la carte : minutes (durée ou heure), ou jours depuis le 24 décembre pour le lever le plus tardif. */
  v: number;
  lever?: number;
  coucher?: number;
  /** Coucher de la veille (changement d'heure). */
  veille?: number;
  /** Lever le plus tardif : le jour exact, et les jours à moins d'une seconde de lui. */
  jour?: string;
  jours?: string[];
}

export function valeurSoleil(mode: ModeSoleilCarte, lat: number, lon: number, jour: string): ValeurSoleil | null {
  const p = { lat, lon };
  if (mode === 'lever-tardif') {
    const debut = `${jour.slice(0, 4)}-12-24`;
    const l: { j: string; m: number }[] = [];
    for (let k = 0; k < 18; k++) {
      const j = ajoute(debut, k);
      const m = instant(p, j, 1);
      if (m != null) l.push({ j, m });
    }
    if (!l.length) return null;
    const max = l.reduce((a, b) => (b.m > a.m ? b : a));
    // Le lever ne bouge que de quelques secondes d'un jour à l'autre autour du plus tardif : égalité à moins d'une seconde.
    const jours = l.filter((x) => max.m - x.m < 1 / 60).map((x) => x.j);
    return { v: (Date.parse(`${max.j}T12:00:00Z`) - Date.parse(`${debut}T12:00:00Z`)) / 86_400_000, lever: max.m, jour: max.j, jours };
  }
  const lever = instant(p, jour, 1);
  const coucher = instant(p, jour, -1);
  if (lever == null || coucher == null) return null;
  if (mode === 'jour-court') return { v: coucher - lever, lever, coucher };
  const veille = instant(p, ajoute(jour, -1), -1);
  return { v: coucher, lever, coucher, veille: veille ?? undefined };
}

export interface CarteSoleil {
  mode: ModeSoleilCarte;
  jour: string;
  annee: number;
  departements: Record<string, ValeurSoleil>;
  villes: (VilleCarte & { val: ValeurSoleil })[];
}

/** Dates de lever le plus tardif : « 31 déc. », ou « 31 déc. – 1er janv. » quand deux matins arrondis à la minute sont à égalité. */
const datesLever = (v: ValeurSoleil) => {
  const l = v.jours?.length ? v.jours : v.jour ? [v.jour] : [];
  return l.length > 1 ? `${dateCourteSoleil(l[0])}–${dateCourteSoleil(l[l.length - 1])}` : l[0] ? dateCourteSoleil(l[0]) : '';
};

export function calculerSoleilCarte(mode: ModeSoleilCarte, aujourdhui: string, annee?: number): CarteSoleil {
  const { jour, annee: a } = periodeSoleil(mode, aujourdhui, annee);
  const departements: Record<string, ValeurSoleil> = {};
  for (const [code, c] of Object.entries(COORDS_DEPARTEMENTS)) {
    const v = valeurSoleil(mode, c.lat, c.lon, jour);
    if (v) departements[code] = v;
  }
  const villes = VILLES_SOLEIL_CARTE.flatMap((c) => {
    const val = valeurSoleil(mode, c.lat, c.lon, jour);
    if (!val) return [];
    const ville: VilleCarte =
      mode === 'lever-tardif'
        ? { ...c, valeur: datesLever(val), detail: `lever ${heureSoleil(val.lever!)}` }
        : mode === 'jour-court'
          ? { ...c, valeur: heureSoleil(val.v), detail: `${heureSoleil(val.lever!)} → ${heureSoleil(val.coucher!)}` }
          : { ...c, valeur: heureSoleil(val.coucher!), detail: val.veille != null ? `la veille ${heureSoleil(val.veille)}` : undefined };
    return [{ ...ville, val }];
  });
  return { mode, jour, annee: a, departements, villes };
}

const RAMPE_ORANGE = ['#fee6ce', '#fdd0a2', '#fdae6b', '#fd8d3c', '#f16913', '#d94801', '#a63603', '#7f2704'];
const RAMPE_NUIT = ['#08306b', '#08519c', '#2171b5', '#4292c6', '#6baed6', '#9ecae1', '#c6dbef'];
const RAMPE_COUCHANT = ['#2c115f', '#5a1a7a', '#8c2981', '#c03a76', '#e8585f', '#fb8a5c', '#fdb777'];

function interpoler(rampe: string[], f: number): string {
  const x = Math.max(0, Math.min(1, f)) * (rampe.length - 1);
  const i = Math.min(rampe.length - 2, Math.floor(x));
  const r = x - i;
  const a = [1, 3, 5].map((k) => parseInt(rampe[i].slice(k, k + 2), 16));
  const b = [1, 3, 5].map((k) => parseInt(rampe[i + 1].slice(k, k + 2), 16));
  const c = a.map((u, k) => Math.round(u + (b[k] - u) * r));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

/** La carte à dessiner : couleurs, légende, villes, ordre d'apparition. */
export function carteSoleil(c: CarteSoleil): CarteDepartements {
  const codes = Object.keys(c.departements);
  const vals = codes.map((k) => c.departements[k].v);
  const ordre = [...codes].sort((a, b) => c.departements[a].v - c.departements[b].v || (COORDS_DEPARTEMENTS[a]?.lon ?? 0) - (COORDS_DEPARTEMENTS[b]?.lon ?? 0));
  if (c.mode === 'lever-tardif') {
    // Une classe par matin : du plus tôt dans l'hiver au plus tard.
    const jours = [...new Set(codes.map((k) => c.departements[k].jour!))].sort();
    const pas = jours.length > 1 ? (RAMPE_ORANGE.length - 1) / (jours.length - 1) : 0;
    const couleur = (j: string) => RAMPE_ORANGE[Math.round(jours.indexOf(j) * pas)];
    return {
      couleurs: Object.fromEntries(codes.map((k) => [k, couleur(c.departements[k].jour!)])),
      villes: c.villes,
      ordre,
      legende: { type: 'classes', titre: 'Matin du lever le plus tardif', classes: jours.map((j) => ({ couleur: couleur(j), libelle: dateCourteSoleil(j) })) },
    };
  }
  const [vMin, vMax] = [Math.min(...vals), Math.max(...vals)];
  const rampe = c.mode === 'jour-court' ? RAMPE_NUIT : RAMPE_COUCHANT;
  const f = (v: number) => (vMax > vMin ? (v - vMin) / (vMax - vMin) : 0.5);
  // Graduations toutes les 10 minutes.
  const graduations: { pos: number; libelle: string }[] = [];
  for (let m = Math.ceil(vMin / 10) * 10; m <= vMax; m += 10) graduations.push({ pos: f(m), libelle: heureSoleil(m) });
  return {
    couleurs: Object.fromEntries(codes.map((k) => [k, interpoler(rampe, f(c.departements[k].v))])),
    villes: c.villes,
    ordre,
    legende: { type: 'degrade', titre: c.mode === 'jour-court' ? 'Durée du jour (du lever au coucher)' : `Heure du coucher du soleil le ${dateLongue(c.jour)}`, couleurs: rampe, graduations },
  };
}

const extremes = (c: CarteSoleil) => {
  const l = [...c.villes].sort((a, b) => a.val.v - b.val.v || a.lon - b.lon);
  return { bas: l[0], haut: l[l.length - 1] };
};
const ecart = (m: number) => (Math.round(m) >= 60 ? heureSoleil(m) : `${Math.round(m)} min`);

export function titreSoleilCarte(c: CarteSoleil): string {
  const { bas, haut } = extremes(c);
  if (!bas || !haut) return 'Le soleil sur la carte';
  if (c.mode === 'lever-tardif') {
    const nord = c.villes.find((v) => v.nom === 'Dunkerque') ?? c.villes[0];
    const sud = c.villes.find((v) => v.nom === 'Ajaccio') ?? c.villes[c.villes.length - 1];
    return `Le lever du soleil le plus tardif : le ${dateLongue(nord.val.jour!)} au nord, le ${dateLongue(sud.val.jour!)} en Corse`;
  }
  if (c.mode === 'jour-court') return `Le jour le plus court : ${bas.valeur} à ${bas.nom}, ${haut.valeur} à ${haut.nom}`;
  return `${c.mode === 'heure-hiver' ? 'Heure d’hiver' : 'Heure d’été'} : le soleil se couche à ${bas.valeur} à ${bas.nom}, ${haut.valeur} à ${haut.nom}`;
}

export function sousSoleilCarte(c: CarteSoleil): string {
  if (c.mode === 'lever-tardif') return `Le matin où le soleil se lève le plus tard, hiver ${c.annee}-${c.annee + 1}. Pas le même jour partout : plus tard au sud`;
  if (c.mode === 'jour-court') return `${majuscule(jourSemaine(c.jour))} ${dateLongue(c.jour)} ${c.jour.slice(0, 4)}, solstice d’hiver : du lever au coucher du soleil`;
  const change = c.mode === 'heure-hiver' ? 'à 3h00, il sera 2h00' : 'à 2h00, il sera 3h00';
  return `Dans la nuit du samedi au ${jourSemaine(c.jour)} ${dateLongue(c.jour)} ${c.jour.slice(0, 4)}, ${change} : l’heure du coucher ce dimanche`;
}
export const sourceSoleilCarte = () => 'Calcul Alertes-Météo (Astronomy Engine) au centre de chaque département et dans les villes, horizon dégagé au niveau de la mer, heure de Paris.';

export function casesSoleilCarte(c: CarteSoleil): CasesClimat {
  const { bas, haut } = extremes(c);
  if (!bas || !haut) return { annee: [], jours: [], records: [] };
  if (c.mode === 'lever-tardif') {
    const nord = c.villes.find((v) => v.nom === 'Dunkerque') ?? bas;
    const sud = c.villes.find((v) => v.nom === 'Ajaccio') ?? haut;
    const tard = c.villes.reduce((a, b) => ((b.val.lever ?? 0) > (a.val.lever ?? 0) ? b : a));
    return {
      annee: [
        { nom: 'Au nord', valeur: nord.valeur, detail: `${nord.nom}, ${nord.detail}`, ton: 'soleil' },
        { nom: 'En Corse', valeur: sud.valeur, detail: `${sud.nom}, ${sud.detail}`, ton: 'soleil' },
        { nom: 'Le plus tard', valeur: heureSoleil(tard.val.lever!), detail: `à ${tard.nom}, ${tard.valeur}`, ton: 'soleil' },
      ],
      jours: [],
      records: [],
    };
  }
  const nom = c.mode === 'jour-court' ? ['Le plus court', 'Le plus long'] : ['Le plus tôt', 'Le plus tard'];
  return {
    annee: [
      { nom: nom[0], valeur: bas.valeur, detail: bas.nom, ton: 'soleil' },
      { nom: nom[1], valeur: haut.valeur, detail: haut.nom, ton: 'soleil' },
      { nom: c.mode === 'jour-court' ? 'Écart nord-sud' : 'Écart est-ouest', valeur: ecart(haut.val.v - bas.val.v), detail: `entre ${bas.nom} et ${haut.nom}`, ton: 'soleil' },
    ],
    jours: [],
    records: [],
  };
}

export function texteSoleilCarte(c: CarteSoleil): string {
  const l = [`${c.mode === 'jour-court' ? '🌑' : c.mode === 'lever-tardif' ? '🌅' : '🕰️'} ${titreSoleilCarte(c)}`, ''];
  if (c.mode === 'lever-tardif') l.push('Le lever le plus tardif de l’année n’arrive pas au solstice mais quelques jours après, et pas le même jour partout : plus on va au sud, plus il arrive tard. Le soir, lui, rallonge depuis la mi-décembre.');
  else if (c.mode === 'jour-court') l.push(`${majuscule(jourSemaine(c.jour))} ${dateLongue(c.jour)}, la France vit son jour le plus court. Dès le lendemain, les journées recommencent à rallonger.`);
  else l.push(`${sousSoleilCarte(c)}. ${c.mode === 'heure-hiver' ? 'Le soleil se couche une heure plus tôt que la veille.' : 'Le soleil se couche une heure plus tard que la veille.'}`);
  l.push('');
  for (const v of [...c.villes].sort((a, b) => a.val.v - b.val.v)) l.push(`• ${v.nom} : ${v.valeur}${v.detail ? ` (${v.detail})` : ''}`);
  return l.join('\n');
}
