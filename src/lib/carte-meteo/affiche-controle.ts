import { compterMots, faitsTemperature, heureParis, longueurTitreCorrecte, typographieFr } from './affiche-textes';
import { nomPropre } from './noms-stations';
import type { ModeTemperature, ReleveTemperature } from './obs-temperature';
import type { MesureEcartee } from './valeurs-aberrantes';

/**
 * Contrôle qualité d'une affiche de températures avant publication : des vérifications automatiques, une note sur 100 et, si une
 * incohérence scientifique majeure subsiste, le blocage de l'export. L'orthographe d'un texte saisi à la main n'est pas vérifiable
 * ici : il est signalé « à relire » et ne rapporte pas ses points.
 */
export type Categorie = 'meteo' | 'carto' | 'graphique' | 'mobile' | 'editorial';

export const CATEGORIES: { id: Categorie; libelle: string; points: number }[] = [
  { id: 'meteo', libelle: 'Rigueur météorologique', points: 30 },
  { id: 'carto', libelle: 'Qualité cartographique', points: 20 },
  { id: 'graphique', libelle: 'Qualité graphique', points: 20 },
  { id: 'mobile', libelle: 'Lisibilité mobile', points: 15 },
  { id: 'editorial', libelle: 'Qualité éditoriale', points: 15 },
];

export interface Verification {
  categorie: Categorie;
  libelle: string;
  points: number;
  obtenus: number;
  detail?: string;
  /** Message de blocage : renseigné seulement si cette vérification, en échec, interdit la publication. */
  bloque?: string;
}

export interface ResultatControle {
  note: number;
  parCategorie: { id: Categorie; libelle: string; points: number; obtenus: number }[];
  verifications: Verification[];
  bloquants: string[];
}

export const NOTE_OBJECTIF = 95;

export function noter(verifications: Verification[]): ResultatControle {
  const parCategorie = CATEGORIES.map((c) => ({ ...c, obtenus: verifications.filter((v) => v.categorie === c.id).reduce((s, v) => s + v.obtenus, 0) }));
  const note = Math.round(parCategorie.reduce((s, c) => s + c.obtenus, 0));
  const bloquants = verifications.filter((v) => v.bloque).map((v) => v.bloque as string);
  return { note, parCategorie, verifications, bloquants };
}

const arrondi = (x: number) => Math.round(x * 10) / 10;

/** Contraste WCAG entre deux couleurs (rapport de 1 à 21). */
export function contraste(a: readonly number[], b: readonly number[]): number {
  const lum = (c: readonly number[]) => {
    const [r, g, bl] = c.map((x) => {
      const s = x / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

export interface EntreeDonnees {
  mode: ModeTemperature;
  jour: 0 | -1;
  complete: boolean;
  jusqua: string;
  debut: string;
  nStations: number;
  maintenant: number;
  /** Mesures aberrantes exclues par le serveur (capteur défaillant). */
  /** Jours annoncés (1 par défaut ; 2 : week-end). */
  nbJours?: number;
  ecartees?: MesureEcartee[];
}

/** Fraîcheur des relevés, nombre de stations, cohérence de la période. */
export function verifierDonnees(e: EntreeDonnees): Verification[] {
  const age = (e.maintenant - Date.parse(e.jusqua)) / 60_000;
  const termine = e.mode !== 'direct' && (e.complete || e.jour === -1);
  const fraicheur: Verification = { categorie: 'meteo', libelle: 'Relevés récents', points: 5, obtenus: 5 };
  if (!termine) {
    if (age > 180) {
      fraicheur.obtenus = 0;
      fraicheur.detail = `derniers relevés vieux de ${Math.round(age / 60)} h`;
      fraicheur.bloque = `Données périmées : derniers relevés à ${heureParis(e.jusqua)}, il y a plus de 3 h.`;
    } else if (age > 90) {
      fraicheur.obtenus = 2.5;
      fraicheur.detail = `derniers relevés vieux de ${Math.round(age)} min`;
    } else fraicheur.detail = `derniers relevés à ${heureParis(e.jusqua)}`;
  } else fraicheur.detail = 'journée terminée';

  const ecartees = e.ecartees ?? [];
  const detailEcartees = ecartees.length
    ? ` ; ${ecartees.length} mesure${ecartees.length > 1 ? 's' : ''} aberrante${ecartees.length > 1 ? 's' : ''} exclue${ecartees.length > 1 ? 's' : ''} (${ecartees.map((x) => `${nomPropre(x.nom)} : ${x.v.toString().replace('.', ',')}°C, ${x.ecart > 0 ? '+' : '−'}${Math.abs(x.ecart).toString().replace('.', ',')}°C par rapport aux stations voisines`).join(' ; ')})`
    : '';
  const stations: Verification = { categorie: 'meteo', libelle: 'Couverture des stations', points: 4, obtenus: e.nStations >= 200 ? 4 : e.nStations >= 50 ? 2 : 0, detail: `${e.nStations} stations${detailEcartees}` };
  if (e.nStations < 50) stations.bloque = `Trop peu de stations (${e.nStations}) pour une carte fiable.`;

  const debut = Date.parse(e.debut);
  const fin = Date.parse(e.jusqua);
  const periodeOk = e.mode === 'direct' || (fin >= debut - 60_000 && fin <= debut + (e.nbJours ?? 1) * 24 * 3_600_000 + 60_000);
  const periode: Verification = { categorie: 'meteo', libelle: 'Période d’observation', points: 3, obtenus: periodeOk ? 3 : 0, detail: periodeOk ? undefined : 'relevés hors de la journée annoncée' };
  if (!periodeOk) periode.bloque = 'La période des relevés ne correspond pas à la journée annoncée.';
  return [fraicheur, stations, periode];
}

export interface EntreeTextes {
  /** Textes tels que saisis ou proposés (avant correction typographique). */
  titre: string;
  sous: string;
  pied: string;
  /** Légende de l'échelle (période, « provisoires »). */
  legende: string;
  stations: ReleveTemperature[];
  altMax: number;
  mode: ModeTemperature;
  jour: 0 | -1;
  complete: boolean;
  jusqua: string;
  /** Début de la période (ISO) : son heure peut être citée (journée de 6 h UTC à 6 h UTC). */
  debut?: string;
  saisiAMain: boolean;
  /** Valeurs calculées que le texte peut citer en plus des relevés (écart moyen à la normale). */
  admises?: number[];
}

const sansAccents = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Vérifications météorologiques et éditoriales des textes. */
export function verifierTextes(e: EntreeTextes): Verification[] {
  const faits = faitsTemperature(e.stations, e.altMax);
  const titre = typographieFr(e.titre);
  const sous = typographieFr(e.sous);
  const texte = `${titre}\n${sous}`;
  const sortie: Verification[] = [];

  // Cohérence entre les textes et les relevés : chaque valeur citée doit exister.
  const coherence: Verification = { categorie: 'meteo', libelle: 'Titre et sous-titre cohérents avec les relevés', points: 10, obtenus: 10 };
  if (!titre.trim()) {
    coherence.obtenus = 0;
    coherence.bloque = 'Le titre est vide.';
  } else if (faits) {
    const valeurs = faits.base.map((s) => s.v);
    const derivees = [Math.floor(faits.ecart), Math.round(faits.ecart), 0, ...(e.admises ?? [])];
    const inconnues: string[] = [];
    for (const m of texte.matchAll(/([−-])?(\d+(?:,\d+)?)[\s\u00a0\u202f]*°C/g)) {
      const x = parseFloat(`${m[1] ? '-' : ''}${m[2].replace(',', '.')}`);
      const entier = !m[2].includes(',');
      const trouve = derivees.includes(x) || valeurs.some((v) => (entier ? Math.abs(v - x) <= 0.5 : Math.abs(v - x) < 0.051));
      if (!trouve) inconnues.push(m[0].replace(/[\u00a0\u202f]/g, ' '));
    }
    const comptes = new Set([faits.sousZero.length, faits.zeroOuMoins.length, faits.base.length]);
    for (const m of texte.matchAll(/(\d+)[\s\u00a0]+stations?/g)) if (!comptes.has(Number(m[1]))) inconnues.push(m[0].replace(/[\u00a0\u202f]/g, ' '));
    if (inconnues.length) {
      coherence.obtenus = 0;
      coherence.detail = `valeur absente des relevés : ${inconnues.join(', ')}`;
      coherence.bloque = `Incohérence entre le texte et les relevés : ${inconnues.join(', ')}.`;
    } else {
      const heures = [...texte.matchAll(/(\d{1,2})[\s\u00a0]*h[\s\u00a0]*(\d{2})/g)].map((m) => `${m[1]}h${m[2]}`);
      const connues = new Set([heureParis(e.jusqua), '0h00', ...(e.debut ? [heureParis(e.debut)] : [])]);
      const hors = heures.filter((h) => !connues.has(h));
      if (hors.length) {
        coherence.obtenus = 7;
        coherence.detail = `heure différente du dernier relevé (${heureParis(e.jusqua)}) : ${hors.join(', ')}`;
      }
    }
  } else {
    coherence.obtenus = 0;
    coherence.bloque = 'Pas assez de stations pour vérifier le texte.';
  }
  sortie.push(coherence);

  const uniteFautive = /°(?!\s*C)|degr[ée]s?\b|celsius/i.test(titre + sous);
  sortie.push({ categorie: 'meteo', libelle: 'Unités de mesure (°C)', points: 3, obtenus: uniteFautive ? 0 : 3, detail: uniteFautive ? 'écrire « °C » après le nombre' : undefined });

  const enCours = e.mode !== 'direct' && e.jour === 0 && !e.complete;
  const interpole = /interpol/i.test(e.pied);
  const provisoire = !enCours || /provisoire/i.test(e.legende);
  sortie.push({
    categorie: 'meteo',
    libelle: 'Mesures et interpolation distinguées, données provisoires signalées',
    points: 3,
    obtenus: (interpole ? 1.5 : 0) + (provisoire ? 1.5 : 0),
    detail: [!interpole && 'la source doit dire que les couleurs sont interpolées', !provisoire && 'journée en cours : préciser « provisoires »'].filter(Boolean).join(' ; ') || undefined,
  });
  const source = /m[ée]t[ée]o-?france/i.test(e.pied);
  sortie.push({ categorie: 'meteo', libelle: 'Source citée', points: 2, obtenus: source ? 2 : 0, detail: source ? undefined : 'citer Météo-France en pied de carte' });

  // Éditorial.
  const mots = compterMots(titre);
  sortie.push({ categorie: 'editorial', libelle: 'Titre court (5 à 12 mots, ou par ligne)', points: 3, obtenus: longueurTitreCorrecte(titre) ? 3 : 0, detail: `${mots} mot${mots > 1 ? 's' : ''}` });

  const corrige = typographieFr(e.titre) !== e.titre.trim() || typographieFr(e.sous) !== e.sous.trim();
  sortie.push({ categorie: 'editorial', libelle: 'Typographie française', points: 4, obtenus: 4, detail: corrige ? 'espaces insécables, apostrophes et signes corrigés automatiquement' : undefined });

  const significatifs = (s: string) => new Set((sansAccents(s).match(/[a-z]{5,}/g) ?? []));
  const a = significatifs(titre);
  const b = significatifs(sous);
  const communs = [...a].filter((m) => b.has(m));
  const repetition = a.size && b.size ? communs.length / Math.min(a.size, b.size) : 0;
  sortie.push({ categorie: 'editorial', libelle: 'Pas de répétition entre titre et sous-titre', points: 3, obtenus: repetition <= 0.34 ? 3 : 0, detail: repetition > 0.34 ? `mots répétés : ${communs.join(', ')}` : undefined });

  const record = /\brecords?\b/i.test(texte);
  const exagere = texte.match(/\b(historique|exceptionnel\w*|inédit\w*|jamais vu|polaire|canicule|apocalyp\w*|monstre|extrême\w*)\b/i);
  sortie.push({
    categorie: 'editorial',
    libelle: 'Pas d’exagération ni de record non vérifié',
    points: 3,
    obtenus: record || exagere ? 0 : 3,
    detail: record ? 'un record ne peut pas être vérifié par cet outil' : exagere ? `terme fort : « ${exagere[0]} »` : undefined,
    bloque: record ? 'Le texte annonce un record, que cet outil ne peut pas vérifier.' : undefined,
  });

  sortie.push({
    categorie: 'editorial',
    libelle: 'Orthographe et noms de lieux',
    points: 2,
    obtenus: e.saisiAMain ? 0 : 2,
    detail: e.saisiAMain ? 'texte saisi à la main : à relire (orthographe non vérifiable ici)' : 'texte proposé par l’outil ; les noms de stations sont écrits comme dans la source Météo-France',
  });
  return sortie;
}

/** Vérification proportionnelle simple. */
export function proportion(categorie: Categorie, libelle: string, points: number, bon: number, total: number, detail?: string): Verification {
  const part = total <= 0 ? 1 : Math.max(0, Math.min(1, bon / total));
  return { categorie, libelle, points, obtenus: arrondi(points * part), detail };
}
