/**
 * Modèles de réglages (« L'Indépendant », « Facebook 66 »…) et historique des productions, gardés sur le serveur
 * (data/studio-modeles.json, voir modeles-serveur.ts). Ce fichier ne contient que les formes et les vérifications,
 * communes au navigateur et au serveur.
 */
import { CODES_DEPARTEMENTS } from '@/lib/carte-meteo/previsions-modeles';
import { estRegionConnue } from '@/lib/carte-meteo/regions-fr';
import { grandeZone } from '@/lib/carte-meteo/grandes-zones';
import { LOGOS_PRESETS } from '@/lib/carte-meteo/logos';
import { DESTINATIONS_EXPORT, type IdDestination } from '@/lib/carte-meteo/formats-export';

export interface TerritoireModele {
  niveau: 'france' | 'region' | 'departement';
  region: string;
  departement: string;
}

export interface Modele {
  id: string;
  nom: string;
  /** null : le modèle ne change pas le territoire. */
  territoire: TerritoireModele | null;
  /** Identifiant d'un logo de LOGOS_PRESETS ; null : le modèle ne change pas le logo. */
  logo: string | null;
  /** null : le modèle ne change pas le format. */
  destination: IdDestination | null;
  /** Dernière modification (ISO). */
  maj: string;
}

export interface Production {
  /** Date du téléchargement (ISO). */
  quand: string;
  /** Adresse de l'outil (chemin du site). */
  outil: string;
  /** Nom de l'outil. */
  titre: string;
  /** Nom du fichier téléchargé. */
  fichier: string;
  /** Territoire choisi à ce moment-là (« Pyrénées-Orientales »…). */
  territoire: string;
}

export const MODELES_MAX = 30;
export const PRODUCTIONS_MAX = 300;
export const NOM_MAX = 60;

const texte = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max) : '');

export function territoireValide(v: unknown): TerritoireModele | null {
  if (!v || typeof v !== 'object') return null;
  const t = v as Partial<TerritoireModele>;
  if (t.niveau === 'france') return { niveau: 'france', region: '', departement: '' };
  if (t.niveau === 'region' && typeof t.region === 'string' && (estRegionConnue(t.region) || (t.region.startsWith('gz:') && !!grandeZone(t.region.slice(3)))))
    return { niveau: 'region', region: t.region, departement: '' };
  if (t.niveau === 'departement' && typeof t.departement === 'string' && CODES_DEPARTEMENTS.includes(t.departement))
    return { niveau: 'departement', region: '', departement: t.departement };
  return null;
}

export const logoValide = (v: unknown): string | null => (typeof v === 'string' && LOGOS_PRESETS.some((l) => l.id === v) ? v : null);
export const destinationValide = (v: unknown): IdDestination | null => (typeof v === 'string' && DESTINATIONS_EXPORT.some((d) => d.id === v) ? (v as IdDestination) : null);
export const idValide = (v: unknown): v is string => typeof v === 'string' && /^[a-z0-9-]{6,40}$/.test(v);

/** Modèle reçu (du navigateur ou du fichier), nettoyé ; null s'il n'a pas de nom ou ne règle rien. */
export function modeleValide(v: unknown): Omit<Modele, 'id' | 'maj'> | null {
  if (!v || typeof v !== 'object') return null;
  const m = v as Record<string, unknown>;
  const nom = texte(m.nom, NOM_MAX);
  const territoire = territoireValide(m.territoire);
  const logo = logoValide(m.logo);
  const destination = destinationValide(m.destination);
  if (!nom || (!territoire && !logo && !destination)) return null;
  return { nom, territoire, logo, destination };
}

/** Production reçue, nettoyée ; null si elle ne vient pas d'un outil du site. */
export function productionValide(v: unknown): Omit<Production, 'quand'> | null {
  if (!v || typeof v !== 'object') return null;
  const p = v as Record<string, unknown>;
  const outil = texte(p.outil, 200);
  const fichier = texte(p.fichier, 160);
  if (!outil.startsWith('/') || outil.startsWith('//') || !fichier) return null;
  return { outil, titre: texte(p.titre, 120) || outil, fichier, territoire: texte(p.territoire, 60) };
}

/** Ajoute une production en tête ; le même fichier du même outil dans les 10 secondes ne compte qu'une fois (double clic). */
export function ajouterProduction(liste: Production[], p: Production): Production[] {
  const premier = liste[0];
  if (premier && premier.outil === p.outil && premier.fichier === p.fichier && Math.abs(Date.parse(p.quand) - Date.parse(premier.quand)) < 10_000) return liste;
  return [p, ...liste].slice(0, PRODUCTIONS_MAX);
}

/** Libellé court des réglages d'un modèle : « Pyrénées-Orientales · Météo Pays Catalan · Facebook ». */
export function resumeModele(m: Pick<Modele, 'territoire' | 'logo' | 'destination'>, nomTerritoire: (t: TerritoireModele) => string): string {
  return [
    m.territoire ? nomTerritoire(m.territoire) : '',
    m.logo ? LOGOS_PRESETS.find((l) => l.id === m.logo)?.nom ?? '' : '',
    m.destination ? DESTINATIONS_EXPORT.find((d) => d.id === m.destination)?.libelle ?? '' : '',
  ]
    .filter(Boolean)
    .join(' · ');
}
