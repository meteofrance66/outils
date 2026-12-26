import { compterMots, longueurTitreCorrecte, typographieFr, type Propositions } from './affiche-textes';
import type { Verification } from './affiche-controle';
import type { PeriodeSolaire, Solaire } from './energie-solaire';
import { milliers } from './fiche-climat';
import type { ReleveTemperature } from './obs-temperature';
import { total, totalNormal } from './pluie-manque';
import { joursEntre, periodePluie, type CumulPluie } from './pluie-totale';
import type { Sujet } from './studio-presse';
import type { MesureEcartee } from './valeurs-aberrantes';

/**
 * Affiche « Énergie solaire en France » : ce que chaque station équipée a reçu au sol, comparé à sa moyenne et à ses autres années (calcul de energie-solaire.ts).
 * Une étoile marque chaque record. Partagé par le serveur, l'affiche et le Studio Presse.
 */
export interface SolaireFrance extends CumulPluie {
  periode: PeriodeSolaire;
  /** Année civile de la carte ; nulle pour les derniers mois. */
  annee: number | null;
  /** Années proposées, de la plus récente à la plus ancienne. */
  annees: number[];
  enCours: boolean;
}
export type StationSolaire = ReleveTemperature & {
  /** Énergie reçue, et moyenne aux mêmes dates (kWh par m²). */
  kwh: number;
  moyenne: number;
  /** Jamais autant (1) ou jamais aussi peu (−1) aux mêmes dates ; 0 sinon, ou si trop de jours sont estimés pour l'affirmer. */
  record: 1 | 0 | -1;
};
export type VueSolaire = 'ecart' | 'kwh';
export const VUES_SOLAIRE: { id: VueSolaire; nom: string }[] = [
  { id: 'ecart', nom: 'Écart avec la moyenne' },
  { id: 'kwh', nom: 'Énergie reçue (kWh par m²)' },
];
/** Années de mesures demandées pour parler de record, et jours estimés admis. */
const ANNEES_RECORD = 20;
const ESTIMES_RECORD = 4;

/** Une station de la carte. */
export function stationSolaire(s: Solaire, lat: number, lon: number): StationSolaire {
  const [kwh, moyenne] = [total(s), totalNormal(s)];
  const r = s.rang!;
  const sens = r.mouilles === 1 ? 1 : r.secs === 1 ? -1 : 0;
  const sur = r.total >= ANNEES_RECORD && s.estimes <= ESTIMES_RECORD;
  const moment = !sens || r.total < ANNEES_RECORD ? '' : sur ? (sens > 0 ? `record en ${r.total} ans` : `jamais aussi peu en ${r.total} ans`) : `estimation, ${s.estimes} jours sans mesure`;
  return {
    id: s.id, nom: s.nom, dep: s.dep, lat, lon, alt: s.alt, h: null, exacte: false, ...(moment ? { moment } : {}),
    v: Math.round((kwh / moyenne - 1) * 1000) / 10, kwh, moyenne, record: sur ? sens : 0,
  };
}

/**
 * Protection contre les faux records : le ciel d'une station ressemble à celui de ses voisines. Un écart trop loin de la médiane des huit plus proches vient d'un capteur
 * déréglé. Sur trois mois, un temps local compte davantage.
 */
export function retirerIsolees(stations: StationSolaire[], court: boolean): { gardees: StationSolaire[]; ecartees: MesureEcartee[] } {
  const max = court ? 16 : 9;
  const gardees: StationSolaire[] = [];
  const ecartees: MesureEcartee[] = [];
  for (const s of stations) {
    const d = (x: StationSolaire) => (x.lat - s.lat) ** 2 + ((x.lon - s.lon) * 0.7) ** 2;
    const v = stations.filter((x) => x !== s).sort((a, b) => d(a) - d(b)).slice(0, 8).map((x) => x.v).sort((a, b) => a - b);
    const mediane = v.length ? (v[(v.length - 1) >> 1] + v[v.length >> 1]) / 2 : s.v;
    if (Math.abs(s.v - mediane) > max) ecartees.push({ nom: s.nom, dep: s.dep, v: s.v, ecart: Math.round((s.v - mediane) * 10) / 10 });
    else gardees.push(s);
  }
  return { gardees, ecartees };
}

export const stationsSolaire = (stations: ReleveTemperature[], vue: VueSolaire): ReleveTemperature[] =>
  vue === 'ecart' ? stations : (stations as StationSolaire[]).map((s) => ({ ...s, v: s.kwh }));
const pourcent = (v: number) => {
  const p = Math.round(v);
  return `${p > 0 ? '+' : p < 0 ? '−' : ''}${Math.abs(p)}`;
};
export const ecrireSolaire = (vue: VueSolaire, v: number): [string, string] => (vue === 'ecart' ? [pourcent(v), '%'] : [milliers(v), 'kWh']);

export interface BilanSolaire { n: number; ecart: number; kwh: number; records: number; recordsBas: number }
/** Moyenne des stations de la zone ; `stations` : celles de la vue « écart ». */
export function bilanSolaire(stations: StationSolaire[]): BilanSolaire | null {
  const n = stations.length;
  if (!n) return null;
  const moyenne = (f: (s: StationSolaire) => number) => stations.reduce((t, s) => t + f(s), 0) / n;
  return { n, ecart: Math.round(moyenne((s) => s.v)), kwh: moyenne((s) => s.kwh), records: stations.filter((s) => s.record > 0).length, recordsBas: stations.filter((s) => s.record < 0).length };
}

const lieuDe = (lieu: string, avecDep: boolean) => ` ${avecDep || lieu === 'en France' ? lieu : lieu.replace(/^sur (?=l)/, 'dans ')}`;
const anneeEntiere = (f: SolaireFrance) => f.annee != null && !f.enCours;
const phrase = (f: SolaireFrance, b: BilanSolaire, ou: string) =>
  b.records / b.n >= 0.5 ? `Énergie solaire : ${anneeEntiere(f) ? 'année record' : 'du jamais vu'}${ou}`
    : Math.abs(b.ecart) < 2 ? `Énergie solaire : dans la moyenne${ou}`
      : `${b.ecart > 0 ? 'Plus' : 'Moins'} d’énergie solaire que d’habitude${ou}`;
const ligneEcart = (b: BilanSolaire, vue: VueSolaire, crochets: boolean) => {
  const [a, c] = crochets ? ['[', ']'] : ['', ''];
  return vue === 'ecart' ? `${a}${pourcent(b.ecart)} %${c} par rapport à la moyenne` : `${a}${milliers(b.kwh)} kWh${c} par m², ${pourcent(b.ecart)} % par rapport à la moyenne`;
};
const ligneRecords = (f: SolaireFrance, b: BilanSolaire) => {
  const bas = b.recordsBas > b.records;
  const n = bas ? b.recordsBas : b.records;
  if (!n) return '';
  const quoi = `${bas ? 'Jamais aussi peu' : 'Jamais autant'} ${anneeEntiere(f) ? 'en un an' : 'à ces dates'}`;
  return `★ ${quoi} : ${b.n === 1 ? 'record de la station' : `record dans ${n} station${n > 1 ? 's' : ''} sur ${b.n}`}`;
};

export function propositionsSolaire(f: SolaireFrance, vue: VueSolaire, stations: StationSolaire[], lieu: string, avecDep: boolean): Propositions | null {
  const b = bilanSolaire(stations);
  const p = b
    ? { titre: [phrase(f, b, lieuDe(lieu, avecDep)), ligneEcart(b, vue, true), ligneRecords(f, b)].filter(Boolean).join('\n'), sous: `${periodePluie(f).replace(/^d/, 'D')}, comparé aux autres années` }
    : { titre: `Énergie solaire${lieuDe(lieu, avecDep)}\nAucune station de la zone ne fait cette mesure`, sous: `Couleurs d’après les stations voisines, ${periodePluie(f)}` };
  return { observees: p, presse: p, reseaux: p, institutionnel: p, choix: 'observees', raison: 'l’énergie reçue dans la zone par rapport à la moyenne, puis les stations qui battent leur record' };
}
/** Phrase qui résume la zone pour le texte de publication. */
export const resumeSolaire = (f: SolaireFrance, b: BilanSolaire) => [ligneEcart(b, 'kwh', false), ligneRecords(f, b).replace('★ ', '')].filter(Boolean).join(' ; ');

const court = (iso: string) => `${iso.slice(8)}/${iso.slice(5, 7)}`;
export const pastilleSolaireFrance = (f: SolaireFrance): [string, string] => ['ÉNERGIE SOLAIRE', anneeEntiere(f) ? `ANNÉE ${f.annee}` : `DU ${court(f.du)} AU ${court(f.au)}`];
export const legendeSolaire = (vue: VueSolaire): [string, string] => (vue === 'ecart' ? ['ÉNERGIE SOLAIRE REÇUE', '% d’écart avec la moyenne · ★ record'] : ['ÉNERGIE SOLAIRE REÇUE', 'kWh par m² · ★ record']);

/** Sujet du Studio Presse, quand le soleil de l'année sort de l'ordinaire. */
export function sujetSolaire(f: SolaireFrance, stations: StationSolaire[], lieu: string, avecDep: boolean): Sujet[] {
  const b = bilanSolaire(stations);
  if (!b || joursEntre(f.du, f.au) < 60) return [];
  const part = Math.max(b.records, b.recordsBas) / b.n;
  if (Math.abs(b.ecart) < 6 && part < 0.3) return [];
  return [{
    id: 'solaire', note: Math.round(Math.min(78, 30 + Math.abs(b.ecart) * 1.5 + part * 30)), rubrique: 'Énergie', couleur: b.ecart > 0 ? '#c2410c' : '#475569',
    titre: typographieFr(phrase(f, b, lieuDe(lieu, avecDep))),
    texte: typographieFr(`${resumeSolaire(f, b)}. Énergie reçue sur un sol plat ${periodePluie(f)}.`),
    carte: 'solaire-france',
  }];
}

/** Contrôle des données et des textes : mêmes catégories et mêmes points que les autres affiches (rigueur 30, qualité éditoriale 15). */
export function verifierSolaire(e: { rapport: SolaireFrance; vue: VueSolaire; stations: StationSolaire[]; total: number; titre: string; sous: string; pied: string; saisi: boolean; maintenant: number }): Verification[] {
  const { rapport: f } = e;
  const b = bilanSolaire(e.stations);
  const net = (s: string) => typographieFr(s).replace(/[[\]]/g, '').replace(/[\u00a0\u202f]/g, ' ');
  const titre = net(e.titre);
  const retard = joursEntre(f.max, new Date(e.maintenant).toISOString().slice(0, 10));
  const juste = !b || titre.includes(net(ligneEcart(b, e.vue, false)));
  const probleme = 'Le titre ne donne pas l’écart de la zone.';
  const mots = (s: string) => new Set(s.toLowerCase().split(/[^\p{L}]+/u).filter((m) => m.length > 4));
  const [a, c] = [mots(titre), [...mots(e.sous)]];
  const repetes = c.length ? c.filter((m) => a.has(m)).length / c.length : 0;
  return [
    f.au === f.max
      ? { categorie: 'meteo', libelle: 'Données récentes', points: 5, obtenus: retard <= 5 ? 5 : retard <= 10 ? 2 : 0, detail: `données jusqu’au ${court(f.max)}` }
      : { categorie: 'meteo', libelle: 'Période passée, terminée', points: 5, obtenus: 5, detail: periodePluie(f) },
    { categorie: 'meteo', libelle: 'Toute la France couverte', points: 4, obtenus: e.total >= 60 ? 4 : e.total >= 35 ? 2 : 0, detail: `${e.total} stations équipées` },
    { categorie: 'meteo', libelle: 'Stations dans la zone', points: 3, obtenus: !b ? 0 : b.n >= 3 ? 3 : 2, detail: `${b?.n ?? 0} station(s)` },
    { categorie: 'meteo', libelle: 'Titre cohérent avec les données', points: 10, obtenus: juste ? 10 : e.saisi ? 5 : 0, detail: juste ? undefined : probleme, bloque: juste || e.saisi ? undefined : probleme },
    { categorie: 'meteo', libelle: 'Unité de mesure', points: 3, obtenus: 3 },
    { categorie: 'meteo', libelle: 'Dates et comparaison expliquées', points: 3, obtenus: e.sous.includes(f.au.slice(0, 4)) ? 3 : 0 },
    { categorie: 'meteo', libelle: 'Source citée', points: 2, obtenus: /météo-france/i.test(e.pied) ? 2 : 0 },
    { categorie: 'editorial', libelle: 'Titre court (5 à 12 mots, ou par ligne)', points: 3, obtenus: longueurTitreCorrecte(titre) ? 3 : 0, detail: `${compterMots(titre)} mots` },
    { categorie: 'editorial', libelle: 'Typographie française', points: 4, obtenus: 4 },
    { categorie: 'editorial', libelle: 'Pas de répétition entre titre et sous-titre', points: 3, obtenus: repetes <= 0.34 ? 3 : 0 },
    { categorie: 'editorial', libelle: 'Sous-titre informatif', points: 3, obtenus: e.sous.trim().length >= 20 ? 3 : 0 },
    { categorie: 'editorial', libelle: 'Textes proposés d’après les données', points: 2, obtenus: e.saisi ? 0 : 2, detail: e.saisi ? 'texte saisi à la main : à relire' : undefined },
  ];
}
