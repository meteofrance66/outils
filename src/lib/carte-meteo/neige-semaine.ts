import { aLieu, typographieFr } from './affiche-textes';
import type { CarteAnnees, PointAnnee } from './carte-annees-dessin';
import type { CaseClimat, CasesClimat } from './fiche-climat';
import type { Sujet } from './studio-presse';

/**
 * Affiche « Probabilité qu'il neige cette semaine » : part des 50 prévisions d'ensemble du CEP (ECMWF) où la neige cumulée sur la période
 * atteint le seuil (1, 5 ou 10 cm), maille par maille et ville par ville. Fichier neige-periodes.json du dépôt cfsv2 (scripts/build_neige.py) :
 * toutes les périodes du jour a au jour b sur 10 jours, calculées à partir du cumul de chaque prévision (on ne peut pas les déduire des
 * probabilités de chaque jour).
 */

export interface PeriodeNeige { debut: string; fin: string; /** Par seuil : % sur la grille, du nord au sud puis d'ouest en est. */ probabilites: number[][]; /** Par seuil : % de chaque ville. */ villes: number[][] }
export interface FichierNeigeSemaine {
  run: string;
  membres: number;
  seuils_cm: number[];
  grille: { nord: number; ouest: number; pas: number; lignes: number; colonnes: number };
  /** [nom, lat, lon] */
  villes: [string, number, number][];
  periodes: PeriodeNeige[];
}

const fini = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Lecture prudente ; les périodes qui commencent avant aujourd'hui sont retirées. */
export function lireNeigeSemaine(brut: unknown, aujourdhui: string): FichierNeigeSemaine | null {
  const d = (brut ?? {}) as Partial<Record<keyof FichierNeigeSemaine, unknown>>;
  const g = d.grille as Partial<FichierNeigeSemaine['grille']> | undefined;
  if (typeof d.run !== 'string' || !fini(d.membres) || !Array.isArray(d.seuils_cm) || !d.seuils_cm.length || !d.seuils_cm.every(fini) || !Array.isArray(d.periodes)) return null;
  if (!g || !fini(g.nord) || !fini(g.ouest) || !fini(g.pas) || !fini(g.lignes) || !fini(g.colonnes)) return null;
  if (!Array.isArray(d.villes) || !d.villes.length || !d.villes.every((v) => Array.isArray(v) && typeof v[0] === 'string' && fini(v[1]) && fini(v[2]))) return null;
  const villes = d.villes as FichierNeigeSemaine['villes'];
  const n = d.seuils_cm.length;
  const taille = g.lignes * g.colonnes;
  const tableau = (t: unknown, k: number) => Array.isArray(t) && t.length === n && t.every((p) => Array.isArray(p) && p.length === k && p.every(fini));
  const date = (x: unknown): x is string => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x);
  const periodes = (d.periodes as PeriodeNeige[]).filter((p) => date(p?.debut) && date(p.fin) && p.debut <= p.fin && p.debut >= aujourdhui && tableau(p.probabilites, taille) && tableau(p.villes, villes.length));
  return periodes.length ? { run: d.run, membres: d.membres, seuils_cm: d.seuils_cm as number[], grille: g as FichierNeigeSemaine['grille'], villes, periodes } : null;
}

/** Jours couverts, dans l'ordre. */
export const joursNeige = (f: FichierNeigeSemaine) => [...new Set(f.periodes.map((p) => p.debut))].sort();
export const periodeNeige = (f: FichierNeigeSemaine, debut: string, fin: string) => f.periodes.find((p) => p.debut === debut && p.fin === fin) ?? null;

const jourSemaine = (iso: string) => new Date(`${iso}T12:00:00Z`).getUTCDay();
/** Du premier jour au dimanche ; au dimanche suivant si la semaine est presque finie (moins de trois jours). */
export function finParDefaut(jours: string[]): string {
  const i = jours.findIndex((j, k) => k >= 2 && jourSemaine(j) === 0);
  return jours[i >= 0 ? i : jours.length - 1];
}

const date = (iso: string, o: Intl.DateTimeFormatOptions) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('fr-FR', { ...o, timeZone: 'UTC' }).replace(/(^| )1(?=$| \p{L})/u, '$11er');
const majuscule = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
/** « mercredi 30 décembre » */
export const jourLong = (iso: string) => date(iso, { weekday: 'long', day: 'numeric', month: 'long' });
/** « Mercredi 30 » */
export const jourCourt = (iso: string) => majuscule(date(iso, { weekday: 'long', day: 'numeric' }));
const joursEntre = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);

/** Classes de la légende : du plus faible au plus fort. */
export const CLASSES_NEIGE_SEMAINE = [
  { min: 0, nom: 'Moins de 10 %', couleur: '#eef2f6' },
  { min: 10, nom: '10 à 29 %', couleur: '#c6dbef' },
  { min: 30, nom: '30 à 49 %', couleur: '#8fc1e3' },
  { min: 50, nom: '50 à 69 %', couleur: '#4f9bd1' },
  { min: 70, nom: '70 à 89 %', couleur: '#2565ae' },
  { min: 90, nom: '90 % et plus', couleur: '#163a7a' },
] as const;
export const couleurNeigeSemaine = (p: number) => [...CLASSES_NEIGE_SEMAINE].reverse().find((c) => p >= c.min)!.couleur;
/** En dessous de 5 %, on écrit « < 5 % » : 2 prévisions sur 50 ne disent presque rien. */
export const pourcent = (p: number) => (p < 5 ? '< 5 %' : `${p} %`);

/** Grand ensemble de chaque ville, pour dire où il neigera quel jour. */
const REGIONS: Record<string, string> = {
  Lille: 'Nord', Amiens: 'Picardie', Rouen: 'Normandie', Caen: 'Normandie', Cherbourg: 'Normandie', Brest: 'Bretagne', Rennes: 'Bretagne',
  Nantes: 'Pays de la Loire', 'Le Mans': 'Pays de la Loire', Tours: 'Centre', Orléans: 'Centre', Bourges: 'Centre', Paris: 'Île-de-France',
  Reims: 'Champagne', Troyes: 'Champagne', Metz: 'Lorraine', Nancy: 'Lorraine', Strasbourg: 'Alsace', Mulhouse: 'Alsace', Gérardmer: 'Vosges',
  Dijon: 'Bourgogne', Auxerre: 'Bourgogne', Besançon: 'Jura', Pontarlier: 'Jura', Poitiers: 'Poitou', 'La Rochelle': 'Charentes',
  Limoges: 'Limousin', 'Clermont-Fd': 'Massif central', Aurillac: 'Massif central', 'Le Puy': 'Massif central', 'Saint-Étienne': 'Massif central',
  Rodez: 'Massif central', Mende: 'Massif central', Lyon: 'Lyonnais', Valence: 'Drôme', Annecy: 'Alpes', Chambéry: 'Alpes', Grenoble: 'Alpes',
  Briançon: 'Alpes', Gap: 'Alpes', Digne: 'Alpes du Sud', Bordeaux: 'Aquitaine', Biarritz: 'Pays basque', Périgueux: 'Périgord',
  Toulouse: 'Toulousain', Pau: 'Béarn', Lourdes: 'Pyrénées', Foix: 'Pyrénées', 'Font-Romeu': 'Pyrénées', Perpignan: 'Roussillon',
  Montpellier: 'Languedoc', Nîmes: 'Gard', Marseille: 'Provence', Nice: 'Côte d’Azur', Ajaccio: 'Corse', Bastia: 'Corse',
};

export interface VilleNeige { nom: string; lat: number; lon: number; p: number }
export interface Quand { jour: string; lieux: string[] }
export interface BilanNeigeSemaine {
  debut: string;
  fin: string;
  seuil: number;
  villes: VilleNeige[];
  /** Villes de la zone, de la plus probable à la moins probable. */
  classees: VilleNeige[];
  quand: Quand[];
  max: number;
}

/**
 * Jour où il neigera le plus probablement, pour chaque ville d'au moins 40 % sur la période : le jour seul le plus probable. Regroupé par jour,
 * quatre jours au plus (ceux qui comptent le plus de lieux), dans l'ordre du calendrier.
 */
export function quandNeige(f: FichierNeigeSemaine, debut: string, fin: string, s: number, villes: VilleNeige[], parVille: boolean): Quand[] {
  const jours = joursNeige(f).filter((j) => j >= debut && j <= fin);
  const parJour = new Map<string, { lieu: string; p: number }[]>();
  for (const v of villes) {
    if (v.p < 40) continue;
    const i = f.villes.findIndex(([n]) => n === v.nom);
    let meilleur: { jour: string; p: number } | null = null;
    for (const j of jours) {
      const p = periodeNeige(f, j, j)?.villes[s][i] ?? 0;
      if (!meilleur || p > meilleur.p) meilleur = { jour: j, p };
    }
    if (!meilleur || meilleur.p < 10) continue;
    const lieu = parVille ? v.nom : (REGIONS[v.nom] ?? v.nom);
    const liste = parJour.get(meilleur.jour) ?? [];
    const deja = liste.find((x) => x.lieu === lieu);
    if (deja) deja.p = Math.max(deja.p, v.p);
    else liste.push({ lieu, p: v.p });
    parJour.set(meilleur.jour, liste);
  }
  // Un lieu n'est cité qu'une fois : le jour où il a le plus de chances.
  const vus = new Set<string>();
  const tries = [...parJour.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  return tries
    .map(([jour, l]) => ({ jour, lieux: l.sort((a, b) => b.p - a.p).map((x) => x.lieu).filter((x) => !vus.has(x) && vus.add(x)) }))
    .filter((q) => q.lieux.length)
    .sort((a, b) => b.lieux.length - a.lieux.length)
    .slice(0, 4)
    .sort((a, b) => a.jour.localeCompare(b.jour));
}

export function bilanNeigeSemaine(f: FichierNeigeSemaine, debut: string, fin: string, s: number, dans: (lat: number, lon: number) => boolean, parVille: boolean): BilanNeigeSemaine | null {
  const per = periodeNeige(f, debut, fin);
  if (!per || !f.seuils_cm[s]) return null;
  const villes = f.villes.map(([nom, lat, lon], i) => ({ nom, lat, lon, p: per.villes[s][i] })).filter((v) => dans(v.lat, v.lon));
  const classees = [...villes].sort((a, b) => b.p - a.p);
  return { debut, fin, seuil: f.seuils_cm[s], villes, classees, quand: quandNeige(f, debut, fin, s, villes, parVille), max: classees[0]?.p ?? 0 };
}

/** « cette semaine » quand la période va d'aujourd'hui (ou demain) au dimanche qui vient ; sinon les dates. */
export function enClairPeriode(debut: string, fin: string, aujourdhui: string): string {
  if (jourSemaine(fin) === 0 && joursEntre(aujourdhui, debut) <= 1 && joursEntre(aujourdhui, fin) <= 6) return 'cette semaine';
  if (debut === fin) return `le ${jourLong(debut)}`;
  return `du ${jourLong(debut)} au ${jourLong(fin)}`;
}

export const titreNeigeSemaine = (b: BilanNeigeSemaine, aujourdhui: string) => {
  const quand = enClairPeriode(b.debut, b.fin, aujourdhui);
  return typographieFr(quand === 'cette semaine' ? 'Probabilité qu’il neige\ncette semaine' : `Probabilité qu’il neige\n${quand}`);
};
export const sousNeigeSemaine = (b: BilanNeigeSemaine) =>
  typographieFr(`${b.debut === b.fin ? majuscule(jourLong(b.debut)) : `Du ${jourLong(b.debut)} au ${jourLong(b.fin)}`} · au moins ${b.seuil} cm de neige, ville par ville`);
export const sourceNeigeSemaine = (f: FichierNeigeSemaine) => {
  const run = new Date(f.run);
  const quand = `${run.toLocaleDateString('fr-FR', { day: 'numeric', month: 'numeric', timeZone: 'Europe/Paris' })} à ${run.toLocaleTimeString('fr-FR', { hour: 'numeric', timeZone: 'Europe/Paris' }).replace(/\s*h$/, '')}h00`;
  return typographieFr(`Source : CEP (ECMWF), ${f.membres} prévisions d’ensemble calculées le ${quand}, données ouvertes CC-BY-4.0. 1 mm d’eau compté pour 1 cm de neige fraîche, tombée sur toute la période ; elle peut fondre en touchant le sol. Mailles de 25 km : relief lissé.`);
};

/** Quatre cases : « Quand ? » jour par jour, complétées par les grandes villes. */
export function casesNeigeSemaine(b: BilanNeigeSemaine): CasesClimat {
  const quand: CaseClimat[] = b.quand.map((q) => ({ nom: jourCourt(q.jour), valeur: q.lieux[0], detail: q.lieux.slice(1, 4).join(', '), ton: 'gel' }));
  const villes = [...GRANDES_VILLES.flatMap((n) => b.villes.filter((v) => v.nom === n)), ...b.classees].filter((v, i, t) => t.indexOf(v) === i);
  const autres: CaseClimat[] = villes.slice(0, Math.max(0, 4 - quand.length)).map((v) => ({ nom: v.nom, valeur: pourcent(v.p), detail: `au moins ${b.seuil} cm`, ton: 'pluie' }));
  return { annee: [...quand, ...autres], jours: [], records: [] };
}

/** Étiquettes écrites en blanc : les deux classes les plus claires prennent un bleu-gris lisible. */
const couleurEtiquette = (p: number) => (p < 10 ? '#64748b' : p < 30 ? '#4b7fb0' : couleurNeigeSemaine(p));
const pointVille = (v: VilleNeige): PointAnnee => ({ nom: v.nom, lat: v.lat, lon: v.lon, alt: 0, couleur: couleurEtiquette(v.p), grand: pourcent(v.p), petit: '' });
const GRANDES_VILLES = ['Paris', 'Lyon', 'Marseille', 'Lille', 'Toulouse', 'Bordeaux', 'Strasbourg', 'Nantes'];

/** Mailles de la grille (couleurs en aplat) et villes : les plus probables d'abord, pour qu'elles gardent leur étiquette. */
export function carteNeigeSemaine(f: FichierNeigeSemaine, b: BilanNeigeSemaine, s: number): Omit<CarteAnnees, 'nbVilles' | 'fond'> {
  const per = periodeNeige(f, b.debut, b.fin)!;
  const { nord, ouest, pas, lignes, colonnes } = f.grille;
  const v = per.probabilites[s];
  // Grille trois fois plus fine, valeurs interpolées : des bords de zones arrondis plutôt que des carrés de 25 km.
  const FIN = 3;
  const points: PointAnnee[] = [];
  for (let i = 0; i <= (lignes - 1) * FIN; i++)
    for (let j = 0; j <= (colonnes - 1) * FIN; j++) {
      const [fi, fj] = [i / FIN, j / FIN];
      const [i0, j0] = [Math.min(lignes - 2, Math.floor(fi)), Math.min(colonnes - 2, Math.floor(fj))];
      const [a, c] = [fi - i0, fj - j0];
      const val = (k: number, l: number) => v[k * colonnes + l];
      const p = (1 - a) * ((1 - c) * val(i0, j0) + c * val(i0, j0 + 1)) + a * ((1 - c) * val(i0 + 1, j0) + c * val(i0 + 1, j0 + 1));
      points.push({ nom: '', lat: nord - fi * pas, lon: ouest + fj * pas, alt: 0, couleur: couleurNeigeSemaine(p), grand: '', petit: '' });
    }
  // Les grandes villes d'abord, puis une alternance forte / faible : la carte montre aussi les villes où il ne neigera pas.
  const ordre: VilleNeige[] = GRANDES_VILLES.flatMap((n) => b.villes.filter((v) => v.nom === n));
  const reste = b.classees.filter((v) => !ordre.includes(v));
  const fortes = reste.filter((v) => v.p >= 10);
  const faibles = reste.filter((v) => v.p < 10).reverse();
  for (let k = 0; k < fortes.length; k++) {
    ordre.push(fortes[k]);
    if (k % 2 === 1 && faibles[(k - 1) / 2]) ordre.push(faibles[(k - 1) / 2]);
  }
  ordre.push(...faibles.filter((v) => !ordre.includes(v)));
  return {
    points,
    villes: ordre.map(pointVille),
    cases: casesNeigeSemaine(b),
    legende: CLASSES_NEIGE_SEMAINE.map(({ nom, couleur }) => ({ nom, couleur })),
    pastille: 'NEIGE',
    flocons: true,
    aplat: pas / FIN,
    lisse: true,
  };
}

export function texteNeigeSemaine(b: BilanNeigeSemaine, lieu: string, aujourdhui: string): string {
  const quand = enClairPeriode(b.debut, b.fin, aujourdhui);
  const fortes = b.classees.filter((v) => v.p >= 50);
  return typographieFr([
    `Probabilité qu’il neige ${quand} ${lieu}`, '',
    fortes.length
      ? `Au moins ${b.seuil} cm de neige est probable à ${fortes.slice(0, 8).map((v) => `${v.nom} (${v.p} %)`).join(', ')}.`
      : `Aucune grande ville n’a plus d’une chance sur deux de voir ${b.seuil} cm de neige ${quand}.`,
    ...b.quand.map((q) => `${jourCourt(q.jour)} : ${q.lieux.join(', ')}.`), '',
    `Ville par ville : ${b.classees.map((v) => `${v.nom} ${pourcent(v.p)}`).join(', ')}.`, '',
    `Le pourcentage est la part des 50 prévisions du modèle européen (CEP) qui donnent au moins ${b.seuil} cm de neige fraîche tombée sur toute la période. La neige peut fondre en touchant le sol.`,
  ].join('\n'));
}

/** Studio Presse : sujet dès qu'une ville de la zone a au moins une chance sur trois de voir 1 cm. */
export function sujetNeigeSemaine(b: BilanNeigeSemaine | null, lieu: string, aujourdhui: string): Sujet[] {
  if (!b || b.max < 30) return [];
  const v = b.classees[0];
  const autres = b.classees.slice(1, 4).filter((x) => x.p >= 30);
  return [{
    id: 'neige-semaine', note: Math.min(90, 40 + Math.round(b.max / 2)), rubrique: 'Neige', couleur: '#1c5fa8', carte: 'neige-semaine',
    titre: typographieFr(`Neige ${enClairPeriode(b.debut, b.fin, aujourdhui)} : ${v.p} % de chances ${aLieu(v.nom)}`),
    texte: typographieFr(`Au moins ${b.seuil} cm de neige d’après les 50 prévisions du CEP${autres.length ? ` ; ${autres.map((x) => `${x.nom} ${x.p} %`).join(', ')}` : ''}. La carte donne la probabilité ville par ville ${lieu}.`),
  }];
}
