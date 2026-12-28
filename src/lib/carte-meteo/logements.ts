import { depuisLambert2e } from '../neige-france/donnees';
import { typographieFr } from './affiche-textes';
import type { CarteAnnees, PointAnnee } from './carte-annees-dessin';
import type { CasesClimat } from './fiche-climat';
import { joursEnClair } from './soleil-week-end';
import type { Sujet } from './studio-presse';

/**
 * Cartes « Fissures des maisons » et « Surchauffe des logements » : des estimations calculées, jamais des mesures ni une vigilance.
 *
 * Fissures : un sol argileux se rétracte quand il sèche, et les murs peuvent se fissurer. On croise la carte officielle des argiles (BRGM) et la
 * rareté de la sécheresse du sol sur trois mois (indice d'humidité de Météo-France, comparé aux mêmes dates depuis 1959).
 * Surchauffe : sans climatisation, un logement suit la chaleur du dehors avec plusieurs jours de retard. On prend la moyenne glissante de la norme
 * EN 16798-1 et on ajoute la chaleur du soleil, des appareils et des habitants : 2°C dans un logement ordinaire, 4°C sous un toit mal isolé
 * (hypothèses). Au-dessus de 26°C, on dort mal.
 */
export interface GrilleLogements { x: number[]; y: number[]; deps: string[]; forte: number[]; moyenne: number[] }
export interface FichierFissures { du: string; au: string; /** Humidité du sol, millièmes. */ v: number[]; /** Autres années au moins aussi sèches. */ r: number[]; n: number }
export interface FichierChaleur { annee: number; au: string; /** Jours : toit mal isolé, puis logement ordinaire. */ a: number[]; b: number[]; /** Dixièmes de jour. */ normale: { a: number[]; b: number[] } }
export interface FichierPrevision { run: string; jours: string[]; /** Moyenne glissante, dixièmes de °C. */ m: number[][] }
export interface EtatLogements { fin: string; premiere: number; ete: number }

export interface LieuLogement { nom: string; dep: string; lat: number; lon: number; alt: number; /** Maille. */ i: number }
interface Maille { i: number; lat: number; lon: number }
type Commune = readonly [string, number, number, number];

export function maillesDeZone(g: GrilleLogements, dans: (dep: string) => boolean): Maille[] {
  return g.x.flatMap((x, i) => {
    if (!g.deps[i] || !g.deps[i].split(' ').some(dans)) return [];
    const [lon, lat] = depuisLambert2e(x, g.y[i]);
    return [{ i, lat, lon }];
  });
}
/** Villes de la zone : Perpignan d'abord, puis les repères, puis les plus peuplées ; sous 600 m, où la maille vaut pour la ville. */
export function villesDeZone(mailles: Maille[], reperes: readonly (readonly [string, number, number, string])[], communes: Record<string, readonly Commune[]>, dans: (dep: string) => boolean): LieuLogement[] {
  const connus = reperes.filter((v) => dans(v[3])).map(([nom, lat, lon, dep]) => ({ nom, lat, lon, dep, alt: communes[dep]?.find((c) => c[0] === nom)?.[3] ?? 0 }));
  connus.sort((a, b) => Number(b.nom === 'Perpignan') - Number(a.nom === 'Perpignan'));
  // Chaque liste va de la plus peuplée à la moins peuplée : la première de chaque département, puis la deuxième…
  const listes = Object.entries(communes).filter(([dep]) => dans(dep));
  const autres = Array.from({ length: listes.length > 20 ? 3 : 40 }, (_, k) => listes.flatMap(([dep, l]) => (l[k] ? [{ nom: l[k][0], lat: l[k][1], lon: l[k][2], alt: l[k][3], dep }] : []))).flat();
  const vus = new Set<string>();
  return [...connus, ...autres].flatMap((v): LieuLogement[] => {
    const cle = `${v.dep}|${v.nom}`;
    if (vus.has(cle) || v.alt > 600) return [];
    vus.add(cle);
    let [d, i] = [0.012, -1];
    for (const m of mailles) {
      const e = (m.lat - v.lat) ** 2 + ((m.lon - v.lon) * 0.7) ** 2;
      if (e < d) [d, i] = [e, m.i];
    }
    return i < 0 ? [] : [{ ...v, i }];
  });
}

const ou = (lieu: string) => lieu.replace(/^sur (?=l)/, 'dans ');
const surQuoi = (lieu: string) => (lieu === 'en France' ? 'de la France' : 'du territoire');
const pourcent = (n: number, total: number) => Math.round((100 * n) / total);
const date = (j: string) => { const [a, m, d] = j.split('-').map(Number); return new Date(Date.UTC(a, m - 1, d)).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).replace(/^1 /, '1er '); };
const pluriel = (n: number) => `${n} jour${n > 1 ? 's' : ''}`;

/* ---------- Fissures ---------- */
/** 0 sol peu argileux, 1 argileux mais pas assez sec, 2 à surveiller, 3 élevé, 4 très élevé. */
export type NiveauFissure = 0 | 1 | 2 | 3 | 4;
export const CLASSES_FISSURES = [
  { nom: 'sol peu argileux', couleur: '#c3cad6' },
  { nom: 'argile, risque faible', couleur: '#6fa85c' },
  { nom: 'à surveiller', couleur: '#eab308' },
  { nom: 'risque élevé', couleur: '#ea580c' },
  { nom: 'risque très élevé', couleur: '#a3122b' },
];
/** Part de la maille (%) à partir de laquelle son sol est compté comme argileux. */
const PART = 30;
/** Au-dessus (millièmes), le sol n'est pas sec, même si c'est rare à cette date. */
const HUMIDE = 500;
export function niveauFissure(forte: number, moyenne: number, v: number, r: number, n: number): NiveauFissure {
  const argile = forte >= PART ? 2 : forte + moyenne >= PART ? 1 : 0;
  if (!argile) return 0;
  // Sécheresse vue moins d'une fois sur 5, sur 10 (seuil des catastrophes naturelles), sur 25.
  const sec = v >= HUMIDE ? 0 : r <= n / 25 ? 3 : r <= n / 10 ? 2 : r <= n / 5 ? 1 : 0;
  return (sec ? 1 + Math.max(1, Math.min(3, sec + argile - 2)) : 1) as NiveauFissure;
}
export interface BilanFissures { n: number; argile: number; surveiller: number; eleve: number; tres: number; ville: LieuLogement & { niveau: NiveauFissure; rang: number; v: number }; recent: boolean; annee: number }
export const fissureEn = (g: GrilleLogements, f: FichierFissures, i: number) => niveauFissure(g.forte[i], g.moyenne[i], f.v[i], f.r[i], f.n);
export function bilanFissures(g: GrilleLogements, f: FichierFissures, mailles: Maille[], villes: LieuLogement[]): BilanFissures | null {
  if (!mailles.length || !villes.length) return null;
  const c = [0, 0, 0, 0, 0];
  for (const m of mailles) c[fissureEn(g, f, m.i)]++;
  const v = villes[0];
  return {
    n: mailles.length, argile: pourcent(mailles.length - c[0], mailles.length), surveiller: pourcent(c[2], mailles.length), eleve: pourcent(c[3] + c[4], mailles.length), tres: pourcent(c[4], mailles.length),
    ville: { ...v, niveau: fissureEn(g, f, v.i), rang: f.r[v.i] + 1, v: f.v[v.i] }, recent: !f.du.endsWith('-07-01') || !f.au.endsWith('-09-30'), annee: Number(f.au.slice(0, 4)),
  };
}
const nomRang = (r: number) => (r === 1 ? 'le plus sec depuis 1959' : `${r}e plus sec depuis 1959`);
export const NOMS_FISSURES = ['sol peu argileux', 'pas de sécheresse rare', 'à surveiller', 'risque élevé', 'risque très élevé'];
export const titreFissures = (b: BilanFissures, lieu: string) =>
  typographieFr(`Maisons : où le sol peut fissurer les murs\n${b.eleve ? `Risque élevé sur ${b.eleve} % ${surQuoi(lieu)}` : b.surveiller ? `À surveiller sur ${b.surveiller} % ${surQuoi(lieu)}` : 'Pas de sécheresse rare des sols argileux'}`);
export const sousFissures = (f: FichierFissures, b: BilanFissures, lieu: string) => typographieFr(`${b.recent ? `Du ${date(f.du)} au ${date(f.au)}` : `Été ${b.annee} (juillet à septembre)`}, ${ou(lieu)}`);
export const sourceFissures = () => typographieFr('Estimation calculée : argiles du BRGM (carte officielle 2026) et humidité des sols de Météo-France. Ni un constat de dégâts, ni une reconnaissance de catastrophe naturelle.');
export function carteFissures(g: GrilleLogements, f: FichierFissures, mailles: Maille[], villes: LieuLogement[], b: BilanFissures, lieu: string): Omit<CarteAnnees, 'nbVilles' | 'fond'> {
  const cases: CasesClimat = {
    annee: [
      { nom: 'Risque élevé', valeur: `${b.eleve} %`, detail: `dont très élevé : ${b.tres} %`, ton: 'chaleur' },
      { nom: 'Sols argileux', valeur: `${b.argile} %`, detail: surQuoi(lieu), ton: 'soleil' },
      { nom: b.ville.nom, valeur: ['Faible', 'Faible', 'À surveiller', 'Élevé', 'Très élevé'][b.ville.niveau], detail: b.ville.rang <= 20 ? `sol ${nomRang(b.ville.rang)}` : 'sécheresse courante', ton: 'temperature' },
      { nom: 'Eau dans le sol', valeur: `${Math.max(0, Math.round(b.ville.v / 10))} %`, detail: `${b.ville.nom}, en moyenne`, ton: 'pluie' },
    ], jours: [], records: [],
  };
  return {
    cases, legende: CLASSES_FISSURES, pastille: 'ESTIMATION', aplat: 0.075,
    points: mailles.map((m) => ({ nom: '', lat: m.lat, lon: m.lon, alt: 0, couleur: CLASSES_FISSURES[fissureEn(g, f, m.i)].couleur, grand: '', petit: '' })),
    villes: villes.map((v): PointAnnee => {
      const k = fissureEn(g, f, v.i);
      return { nom: v.nom, lat: v.lat, lon: v.lon, alt: v.alt, couleur: k ? CLASSES_FISSURES[k].couleur : '#64748b', grand: ['Peu d’argile', 'Faible', 'À surveiller', 'Élevé', 'Très élevé'][k], petit: '' };
    }),
  };
}
const phrasesFissures = (b: BilanFissures, lieu: string) => [
  b.eleve ? `Le risque de fissures est élevé sur ${b.eleve} % ${surQuoi(lieu)} : un sol argileux et une sécheresse rare.` : b.surveiller ? `Situation à surveiller sur ${b.surveiller} % ${surQuoi(lieu)}.` : 'Aucune sécheresse rare sur les sols argileux.',
  `${b.ville.nom} : ${NOMS_FISSURES[b.ville.niveau]}${b.ville.rang <= 20 ? `, sol ${nomRang(b.ville.rang)}` : ''}.`,
].join(' ');
export const texteFissures = (g: GrilleLogements, f: FichierFissures, b: BilanFissures, lieu: string, villes: LieuLogement[]) => typographieFr([
  `Fissures des maisons ${ou(lieu)} : ${b.recent ? `du ${date(f.du)} au ${date(f.au)}` : `été ${b.annee}`}`, '', phrasesFissures(b, lieu), '',
  'Pourquoi : l’argile se rétracte en séchant, puis gonfle quand la pluie revient. Le terrain bouge et les murs peuvent se fissurer, surtout ceux des maisons aux fondations peu profondes.', '',
  `Ville par ville : ${villes.map((v) => `${v.nom}, ${NOMS_FISSURES[fissureEn(g, f, v.i)]}`).join(' ; ')}.`, '',
  'Une fissure apparaît ou s’agrandit ? Photographiez-la avec la date, prévenez votre assurance et signalez-la à la mairie, qui peut demander la reconnaissance de catastrophe naturelle.', '',
  'Estimation calculée avec la carte des argiles du BRGM et l’humidité des sols de Météo-France. Ce n’est pas un constat de dégâts.',
].join('\n'));
export function sujetFissures(b: BilanFissures | null, lieu: string): Sujet[] {
  if (!b || !b.recent || b.eleve < 15) return [];
  return [{
    id: 'fissures', note: Math.round(Math.min(74, 46 + b.eleve * 0.45)), rubrique: 'Sécheresse', couleur: '#a3122b', carte: 'fissures',
    titre: typographieFr(`Sols argileux très secs : maisons à surveiller sur ${b.eleve} % ${lieu === 'en France' ? 'de la France' : `du territoire ${ou(lieu)}`}`),
    texte: typographieFr(`Sur les trois derniers mois. ${phrasesFissures(b, lieu)} Estimation calculée, pas un constat de dégâts.`),
  }];
}

/* ---------- Surchauffe ---------- */
export type Logement = 'toit' | 'ordinaire';
export const LOGEMENTS: { id: Logement; nom: string; court: string }[] = [
  { id: 'toit', nom: 'Sous un toit mal isolé', court: 'sous un toit mal isolé' },
  { id: 'ordinaire', nom: 'Logement ordinaire', court: 'dans un logement ordinaire' },
];
const APPORT: Record<Logement, number> = { toit: 40, ordinaire: 20 };
export const CLASSES_JOURS = [
  { nom: 'aucun jour', couleur: '#8fb7d9' },
  { nom: '1 à 14 jours', couleur: '#f5d76e' },
  { nom: '15 à 39 jours', couleur: '#f59e0b' },
  { nom: '40 à 69 jours', couleur: '#dc4a1f' },
  { nom: '70 jours ou plus', couleur: '#8b1230' },
];
export const classeJours = (n: number) => (n < 1 ? 0 : n < 15 ? 1 : n < 40 ? 2 : n < 70 ? 3 : 4);
export const CLASSES_PREVUES = [
  { nom: 'pas de surchauffe', couleur: '#8fb7d9' },
  { nom: 'chaud : 26 à 27°C', couleur: '#f59e0b' },
  { nom: 'très chaud : 28 à 29°C', couleur: '#dc4a1f' },
  { nom: 'étouffant : 30°C ou plus', couleur: '#8b1230' },
];
/** Température estimée dedans (°C, arrondie) d'après la moyenne glissante du dehors (dixièmes). */
export const dedans = (m: number, l: Logement) => Math.floor((m + APPORT[l]) / 10);
export const classePrevue = (t: number) => (t < 26 ? 0 : t < 28 ? 1 : t < 30 ? 2 : 3);

export interface BilanChaleur { moyenne: number; normale: number; touche: number; ville: LieuLogement & { jours: number; normale: number }; pire: LieuLogement & { jours: number }; finie: boolean }
const serie = (f: Pick<FichierChaleur, 'a' | 'b'>, l: Logement) => (l === 'toit' ? f.a : f.b);
export function bilanChaleur(f: FichierChaleur, l: Logement, mailles: Maille[], villes: LieuLogement[]): BilanChaleur | null {
  if (!mailles.length || !villes.length) return null;
  const [j, n] = [serie(f, l), serie(f.normale, l)];
  const moyenne = (v: number[]) => mailles.reduce((s, m) => s + v[m.i], 0) / mailles.length;
  const pire = villes.reduce((a, b) => (j[b.i] > j[a.i] ? b : a));
  return {
    moyenne: Math.round(moyenne(j)), normale: Math.round(moyenne(n) / 10), touche: pourcent(mailles.filter((m) => j[m.i] > 0).length, mailles.length),
    ville: { ...villes[0], jours: j[villes[0].i], normale: Math.round(n[villes[0].i] / 10) }, pire: { ...pire, jours: j[pire.i] }, finie: f.au.endsWith('-12-31'),
  };
}
const nomLogement = (l: Logement) => LOGEMENTS.find((x) => x.id === l)!.court;
export const titreChaleur = (f: FichierChaleur, b: BilanChaleur) =>
  typographieFr(`Logements trop chauds en ${f.annee}\n${b.ville.jours ? `${pluriel(b.ville.jours)} de surchauffe à ${b.ville.nom}` : b.pire.jours ? `Jusqu’à ${pluriel(b.pire.jours)}, à ${b.pire.nom}` : 'Aucun jour de surchauffe'}`);
export const sousChaleur = (f: FichierChaleur, b: BilanChaleur, l: Logement, lieu: string) => typographieFr(`Jours au-dessus de 26°C dedans, sans climatisation, ${nomLogement(l)}, ${ou(lieu)}${b.finie ? '' : ` (jusqu’au ${date(f.au)})`}`);
export const sourceChaleur = (l: Logement) => typographieFr(`Estimation calculée d’après les températures de Météo-France : moyenne du dehors sur plusieurs jours, plus ${APPORT[l] / 10}°C (hypothèse). Pas une mesure dans les logements.`);
export function carteChaleur(f: FichierChaleur, l: Logement, mailles: Maille[], villes: LieuLogement[], b: BilanChaleur, lieu: string): Omit<CarteAnnees, 'nbVilles' | 'fond'> {
  const j = serie(f, l);
  const couleur = (i: number) => CLASSES_JOURS[classeJours(j[i])].couleur;
  return {
    cases: { annee: [
      { nom: b.ville.nom, valeur: pluriel(b.ville.jours), detail: `normale : ${b.ville.normale}`, ton: 'chaleur' },
      { nom: 'En moyenne', valeur: pluriel(b.moyenne), detail: `normale : ${b.normale}`, ton: 'temperature' },
      { nom: 'Ville la plus touchée', valeur: pluriel(b.pire.jours), detail: b.pire.nom, ton: 'soleil' },
      { nom: 'Territoire touché', valeur: `${b.touche} %`, detail: 'un jour au moins', ton: 'pluie' },
    ], jours: [], records: [] },
    legende: CLASSES_JOURS, pastille: 'ESTIMATION', aplat: 0.075,
    points: mailles.map((m) => ({ nom: '', lat: m.lat, lon: m.lon, alt: 0, couleur: couleur(m.i), grand: '', petit: '' })),
    villes: villes.map((v) => ({ nom: v.nom, lat: v.lat, lon: v.lon, alt: v.alt, /* Le jaune pâle de la carte rendrait le nombre, écrit en blanc, illisible. */ couleur: ['#4a86b8', '#b8860b'][classeJours(j[v.i])] ?? couleur(v.i), grand: String(j[v.i]), petit: j[v.i] > 1 ? 'jours' : 'jour' })),
  };
}
const CONSEILS = 'Les bons gestes : fermer volets et fenêtres dès le matin, aérer la nuit quand il fait plus frais dehors, éviter four et appareils qui chauffent, et prendre des nouvelles des personnes fragiles.';
export const texteChaleur = (f: FichierChaleur, b: BilanChaleur, l: Logement, lieu: string, villes: LieuLogement[]) => {
  const j = serie(f, l);
  return typographieFr([
    `Logements trop chauds ${ou(lieu)} en ${f.annee}${b.finie ? '' : ` (jusqu’au ${date(f.au)})`}`, '',
    `${b.ville.nom} : ${pluriel(b.ville.jours)} de surchauffe ${nomLogement(l)} sans climatisation, contre ${b.ville.normale} en année normale. En moyenne ${ou(lieu)} : ${pluriel(b.moyenne)}, contre ${b.normale}.`, '',
    `Ville par ville : ${villes.map((v) => `${v.nom}, ${j[v.i]}`).join(' ; ')} (en jours).`, '', CONSEILS, '',
    `Estimation calculée d’après les températures de Météo-France : plus de 26°C dedans. Ce n’est pas une mesure, et chaque logement est différent.`,
  ].join('\n'));
};

export interface BilanPrevision { chaud: number; tres: number; ville: LieuLogement & { t: number }; pire: LieuLogement & { t: number } }
export function bilanPrevision(p: FichierPrevision, k: number, l: Logement, mailles: Maille[], villes: LieuLogement[]): BilanPrevision | null {
  if (!mailles.length || !villes.length || !p.m[k]) return null;
  const t = (i: number) => dedans(p.m[k][i], l);
  const part = (s: number) => pourcent(mailles.filter((m) => t(m.i) >= s).length, mailles.length);
  const pire = villes.reduce((a, b) => (p.m[k][b.i] > p.m[k][a.i] ? b : a));
  return { chaud: part(26), tres: part(28), ville: { ...villes[0], t: t(villes[0].i) }, pire: { ...pire, t: t(pire.i) } };
}
/** Sous 26°C, le logement est chauffé ou frais : une température estimée n'aurait pas de sens. */
const estime = (t: number) => (t < 26 ? 'moins de 26°C' : `${t}°C`);
export const titrePrevision = (b: BilanPrevision, lieu: string) => typographieFr(`Surchauffe des logements\n${b.chaud ? `Attendue sur ${b.chaud} % ${surQuoi(lieu)}` : 'Aucune surchauffe prévue'}`);
export const sousPrevision = (p: FichierPrevision, k: number, l: Logement, lieu: string) => typographieFr(`${joursEnClair([p.jours[k]])}, ${nomLogement(l)} sans climatisation, ${ou(lieu)}`);
export const sourcePrevision = (p: FichierPrevision, l: Logement) => sourceChaleur(l).replace('les températures de Météo-France', `les prévisions de Météo-France (ARPEGE, calcul du ${date(p.run.slice(0, 10))})`);
export function cartePrevision(p: FichierPrevision, k: number, l: Logement, mailles: Maille[], villes: LieuLogement[], b: BilanPrevision, lieu: string): Omit<CarteAnnees, 'nbVilles' | 'fond'> {
  const t = (i: number) => dedans(p.m[k][i], l);
  const couleur = (i: number) => CLASSES_PREVUES[classePrevue(t(i))].couleur;
  return {
    cases: { annee: [
      { nom: 'Surchauffe', valeur: `${b.chaud} %`, detail: surQuoi(lieu), ton: 'chaleur' },
      { nom: 'Dont 28°C ou plus', valeur: `${b.tres} %`, detail: surQuoi(lieu), ton: 'chaleur' },
      { nom: b.ville.nom, valeur: b.ville.t < 26 ? 'Non' : `${b.ville.t}°C`, detail: b.ville.t < 26 ? 'pas de surchauffe' : 'dedans, estimation', ton: 'temperature' },
      { nom: 'Ville la plus touchée', valeur: b.pire.t < 26 ? 'Aucune' : `${b.pire.t}°C`, detail: b.pire.t < 26 ? 'pas de surchauffe' : b.pire.nom, ton: 'soleil' },
    ], jours: [], records: [] },
    legende: CLASSES_PREVUES, pastille: 'ESTIMATION', aplat: 0.075,
    points: mailles.map((m) => ({ nom: '', lat: m.lat, lon: m.lon, alt: 0, couleur: couleur(m.i), grand: '', petit: '' })),
    villes: villes.map((v) => ({ nom: v.nom, lat: v.lat, lon: v.lon, alt: v.alt, couleur: t(v.i) < 26 ? '#4a86b8' : couleur(v.i), grand: t(v.i) < 26 ? 'Non' : `${t(v.i)}°C`, petit: '' })),
  };
}
export const textePrevision = (p: FichierPrevision, k: number, l: Logement, b: BilanPrevision, lieu: string, villes: LieuLogement[]) => typographieFr([
  `Surchauffe des logements ${ou(lieu)} : ${joursEnClair([p.jours[k]]).toLowerCase()}`, '',
  b.chaud ? `Plus de 26°C attendus ${nomLogement(l)} sans climatisation sur ${b.chaud} % ${surQuoi(lieu)}. ${b.ville.nom} : ${estime(b.ville.t)}.` : `Aucune surchauffe prévue ${nomLogement(l)}.`,
  ...(b.chaud ? ['', `Ville par ville : ${villes.map((v) => `${v.nom}, ${estime(dedans(p.m[k][v.i], l))}`).join(' ; ')}.`, '', CONSEILS] : []), '',
  'Estimation calculée d’après les prévisions de Météo-France. Ce n’est ni une mesure, ni la vigilance canicule officielle.',
].join('\n'));
export function sujetChaleur(p: FichierPrevision, k: number, b: BilanPrevision | null, lieu: string): Sujet[] {
  if (!b || b.chaud < 15) return [];
  return [{
    id: 'surchauffe', note: Math.round(Math.min(82, 50 + b.chaud * 0.32)), rubrique: 'Chaleur', couleur: '#dc4a1f', carte: 'surchauffe',
    titre: typographieFr(`Logements étouffants sur ${b.chaud} % ${lieu === 'en France' ? 'de la France' : `du territoire ${ou(lieu)}`}`),
    texte: typographieFr(`${joursEnClair([p.jours[k]])}, plus de 26°C attendus dans un logement ordinaire sans climatisation. ${b.ville.nom} : ${estime(b.ville.t)}. Estimation calculée, pas une vigilance officielle.`),
  }];
}
