import { typographieFr } from './affiche-textes';
import type { CarteAnnees, PointAnnee } from './carte-annees-dessin';
import type { CasesClimat } from './fiche-climat';
import { joursEnClair } from './soleil-week-end';
import type { Sujet } from './studio-presse';
import { aVille } from './temperature-mer';

/** Carte « Production solaire prévue » : rayonnement prévu par Météo-France, converti en électricité pour une installation type (scripts/soleil-prevu). */
export interface PointProduction { nom: string; dep: string; lat: number; lon: number; alt: number; altVille?: number; hab: number; /** Énergie reçue au sol (kWh/m²). */ sol: number; /** Production de 1 kWc (kWh). */ kwh: number }
/** Nom, département, latitude, longitude, habitants, énergie au sol et production de 1 kWc, jour par jour. */
export type LieuSolaire = [nom: string, dep: string, lat: number, lon: number, hab: number, sol: number[], kwh: number[]];
export interface FichierSolaire { run: string; maj: string; jours: string[]; points: LieuSolaire[] }
export const PUISSANCES = [1, 3, 6, 9] as const;
export type Puissance = (typeof PUISSANCES)[number];

export const pointsDuJour = (f: FichierSolaire, jour: string, altitudes: ReadonlyMap<string, number>): PointProduction[] => {
  const k = Math.max(0, f.jours.indexOf(jour));
  return f.points.map(([nom, dep, lat, lon, hab, sol, kwh]) => ({ nom, dep, lat, lon, alt: altitudes.get(`${dep}|${nom}`) ?? 0, hab, sol: sol[k], kwh: kwh[k] }));
};
/** Production d'un jour, pour 1 kWc. */
export const CLASSES_PRODUCTION = [
  { min: 0, couleur: '#5d6b84' }, { min: 0.7, couleur: '#4f8fb8' }, { min: 1.5, couleur: '#8a9a2a' }, { min: 2.5, couleur: '#d3a300' }, { min: 3.5, couleur: '#e8801c' }, { min: 4.7, couleur: '#cf2f1c' },
];
const classe = (kwh: number) => CLASSES_PRODUCTION.reduce((m, c) => (kwh >= c.min ? c : m));
const nombre = (x: number) => (x < 10 ? Math.round(x * 10) / 10 : Math.round(x)).toLocaleString('fr-FR');
const kWh = (p: PointProduction | number, kwc: number) => `${nombre((typeof p === 'number' ? p : p.kwh) * kwc)} kWh`;

export interface BilanProduction { moyenne: number; ville: PointProduction; haut: PointProduction; bas: PointProduction }
/** Les extrêmes sont cherchés parmi toutes les villes que la carte peut écrire ; `extremesDevant` les y place en premier. */
const VUES = 60;
export function bilanProduction(points: PointProduction[], villes: PointProduction[]): BilanProduction | null {
  if (!points.length || !villes.length) return null;
  const vues = villes.slice(0, VUES);
  return {
    moyenne: points.reduce((s, p) => s + p.kwh, 0) / points.length, ville: villes.find((v) => v.nom === 'Perpignan') ?? villes[0],
    haut: vues.reduce((m, p) => (p.kwh > m.kwh ? p : m)), bas: vues.reduce((m, p) => (p.kwh < m.kwh ? p : m)),
  };
}
/** La ville de référence, puis les deux extrêmes cités : sûrs d'être sur la carte ; rien au-delà des villes comparées. */
export const extremesDevant = (villes: PointProduction[], b: BilanProduction): PointProduction[] => [...new Set([b.ville, b.haut, b.bas, ...villes.slice(0, VUES)])];
const ou = (lieu: string) => lieu.replace(/^sur (?=l)/, 'dans ');
export function titreProduction(b: BilanProduction, kwc: Puissance): string {
  const villes = `${kWh(b.haut, kwc)} ${aVille(b.haut.nom)}, ${kWh(b.bas, kwc)} ${aVille(b.bas.nom)}`;
  // Noms trop longs : une ligne de plus couperait la date sur l'affiche verticale.
  const suite = kWh(b.haut, kwc) === kWh(b.bas, kwc) ? `Environ ${kWh(b.ville, kwc)} dans la journée` : villes.length > 42 ? `De ${nombre(b.bas.kwh * kwc)} à ${kWh(b.haut, kwc)} dans la journée` : villes;
  return typographieFr(`Que vont produire les panneaux solaires ?\n${suite}`);
}
export const sousProduction = (jour: string, kwc: Puissance, lieu: string) => typographieFr(`${joursEnClair([jour])}, installation de ${kwc} kWc, ${ou(lieu)}`);
export function sourceProduction(f: Pick<FichierSolaire, 'run'>): string {
  const quand = new Date(f.run).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: 'numeric', timeZone: 'Europe/Paris' }).replace(/(^|[^\d])1 (?=janv|févr|mars|avr|mai|juin|juil|août|sept|oct|nov|déc)/i, '$11er ').replace(' à ', ', ');
  return typographieFr(`Rayonnement prévu par Météo-France (ARPEGE 0,1°, calcul du ${quand}). Production estimée : panneaux plein sud à 30°, sans ombre ni neige.`);
}
export function casesProduction(b: BilanProduction, kwc: Puissance): CasesClimat {
  return {
    annee: [
      { nom: b.ville.nom, valeur: kWh(b.ville, kwc), detail: `avec ${kwc} kWc`, ton: 'soleil' },
      { nom: 'La plus forte', valeur: kWh(b.haut, kwc), detail: b.haut.nom, ton: 'chaleur' },
      { nom: 'La plus faible', valeur: kWh(b.bas, kwc), detail: b.bas.nom, ton: 'vent' },
      { nom: 'En moyenne', valeur: kWh(b.moyenne, kwc), detail: 'sur toute la zone', ton: 'temperature' },
    ],
    jours: [], records: [],
  };
}
const phrases = (b: BilanProduction, kwc: Puissance, lieu: string) =>
  `Une installation de ${kwc} kWc devrait produire environ ${kWh(b.moyenne, kwc)} dans la journée en moyenne ${ou(lieu)}, et ${kWh(b.ville, kwc)} ${aVille(b.ville.nom)}.${kWh(b.haut, kwc) === kWh(b.bas, kwc) ? '' : ` Cela va de ${kWh(b.bas, kwc)} ${aVille(b.bas.nom)} à ${kWh(b.haut, kwc)} ${aVille(b.haut.nom)}.`}`;
export const texteProduction = (jour: string, b: BilanProduction, kwc: Puissance, lieu: string, villes: PointProduction[]) =>
  typographieFr([
    '☀️ Que vont produire les panneaux solaires ?', `${joursEnClair([jour])}, ${ou(lieu)}`, '', phrases(b, kwc, lieu), '',
    `Ville par ville, pour ${kwc} kWc : ${villes.map((v) => `${v.nom} ${kWh(v, kwc)}`).join(', ')}.`, '',
    'Estimation pour des panneaux plein sud, inclinés à 30°, sans ombre ni neige. Le kWc est la puissance maximale des panneaux : 3 kWc font environ 15 m² de toit.', '',
    'D’après le rayonnement solaire prévu par Météo-France.',
  ].join('\n'));
/** Studio Presse : une journée très productive, très faible, ou très partagée. */
export function sujetProduction(jour: string, b: BilanProduction | null, lieu: string): Sujet[] {
  if (!b) return [];
  const partage = b.haut.kwh - b.bas.kwh;
  if (b.moyenne < 3 && b.moyenne > 0.9 && partage < 2) return [];
  return [{
    id: 'production-solaire', note: Math.round(44 + Math.min(18, partage * 4 + Math.max(0, b.moyenne - 3) * 4)), rubrique: 'Soleil', couleur: '#d3a300', carte: 'production-solaire',
    titre: typographieFr(`Panneaux solaires : ${kWh(b.haut, 3)} ${aVille(b.haut.nom)}, ${kWh(b.bas, 3)} ${aVille(b.bas.nom)}`), texte: typographieFr(`${joursEnClair([jour])}. ${phrases(b, 3, lieu)}`),
  }];
}
const point = (p: PointProduction, kwc: Puissance): PointAnnee => ({ nom: p.nom, lat: p.lat, lon: p.lon, alt: p.altVille ?? p.alt, couleur: classe(p.kwh).couleur, grand: nombre(p.kwh * kwc), petit: 'kWh' });
export const carteProduction = (points: PointProduction[], villes: PointProduction[], b: BilanProduction, kwc: Puissance): Omit<CarteAnnees, 'nbVilles' | 'fond'> => ({
  points: points.map((p) => point(p, kwc)), villes: villes.map((p) => point(p, kwc)), cases: casesProduction(b, kwc), pastille: 'PRODUCTION SOLAIRE PRÉVUE',
  legende: CLASSES_PRODUCTION.map((c, i) => ({ nom: i ? `dès ${nombre(c.min * kwc)} kWh` : `moins de ${nombre(CLASSES_PRODUCTION[1].min * kwc)} kWh`, couleur: c.couleur })),
  aplat: 0.1, lisse: true,
});
