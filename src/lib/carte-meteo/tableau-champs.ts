/**
 * Tableau des valeurs et classements de la période sous les « cartes en couleurs » : mêmes points et mêmes valeurs que les cartes,
 * arrondies comme elles (pluie au-delà de 20 mm et rafales de 5 en 5).
 */
import { DEPARTEMENTS_FR } from './departements-fr';
import { arrondiCarte, type PointTexte } from './dossier-cartes';
import { rangGrandeVille } from './grandes-villes';
import type { PointChampJour, ThemeChamp } from './planche-champs';

export interface JourTableau {
  iso: string;
  points: PointChampJour[] | null;
}

export type IdColonne = 'tx' | 'tn' | 'tap' | 'pluie' | 'rafale';
export interface ColonneTableau {
  id: IdColonne;
  titre: string;
  unite: '°C' | 'mm' | 'km/h';
  /** Thème dont la couleur est reprise (échelle de la carte). */
  couleur: Exclude<ThemeChamp, 'resume'>;
  valeur: (p: PointChampJour) => number | null | undefined;
  /** Heure de Paris de la valeur ; absente pour la pluie, qui est un cumul. */
  heure?: (p: PointChampJour) => number | null | undefined;
}

const COLONNES: Record<IdColonne, ColonneTableau> = {
  tx: { id: 'tx', titre: 'Maxi', unite: '°C', couleur: 'tx', valeur: (p) => p.tx, heure: (p) => p.heures?.tx },
  tn: { id: 'tn', titre: 'Mini', unite: '°C', couleur: 'tn', valeur: (p) => p.tn, heure: (p) => p.heures?.tn },
  tap: { id: 'tap', titre: 'Après-midi', unite: '°C', couleur: 'tx', valeur: (p) => p.tap ?? p.tx, heure: (p) => (p.tap != null ? p.heures?.tap : p.heures?.tx) },
  pluie: { id: 'pluie', titre: 'Pluie', unite: 'mm', couleur: 'pluie', valeur: (p) => p.pluie },
  rafale: { id: 'rafale', titre: 'Rafales', unite: 'km/h', couleur: 'rafales', valeur: (p) => p.rafale, heure: (p) => p.heures?.rafale },
};

/** Colonnes de chaque jour : ce que la carte montre. */
export const colonnesDuTheme = (theme: ThemeChamp): ColonneTableau[] =>
  theme === 'resume' ? [COLONNES.pluie, COLONNES.rafale, COLONNES.tap] : [COLONNES[theme === 'rafales' ? 'rafale' : theme]];

export interface CelluleTableau {
  valeur: number;
  heure: number | null;
}
export interface LigneChamps {
  code: string;
  nom: string;
  /**
   * Seconde ligne du nom. France : le département d'une grande ville, ou la ville dont viennent les valeurs d'un département ; elle peut
   * changer d'un modèle à l'autre (« Roujan puis Montpellier »), d'où le nom du département en premier dans ce cas.
   */
  detail: string | null;
  dep: string | null;
  /** Une case par jour, puis par colonne ; null : pas de valeur. */
  jours: (CelluleTableau | null)[][];
}

/** Grandes villes de France parmi les chefs-lieux, de la plus peuplée à la moins peuplée. */
const VILLES_DE_FRANCE = [
  'Paris', 'Marseille', 'Lyon', 'Toulouse', 'Nice', 'Nantes', 'Montpellier', 'Strasbourg', 'Bordeaux', 'Lille', 'Rennes', 'Reims', 'Toulon', 'Saint-Étienne', 'Dijon', 'Grenoble', 'Nîmes', 'Angers', 'Clermont-Ferrand', 'Le Mans', 'Brest',
  'Tours', 'Amiens', 'Annecy', 'Limoges', 'Metz', 'Perpignan', 'Besançon', 'Orléans', 'Rouen', 'Caen', 'Nancy', 'Avignon', 'Poitiers', 'Pau', 'La Rochelle', 'Ajaccio', 'Bastia', 'Quimper',
];
/** Petite couronne : presque les valeurs de Paris, elle prendrait trois lignes de plus. */
const PETITE_COURONNE = new Set(['92', '93', '94']);

export type OrdreTableau = 'villes' | 'valeurs' | 'alphabetique';

/** Points de la zone sans les doublons de Paris (France : un point par département). */
const pointsUtiles = (points: PointChampJour[] | null, france: boolean) => (points ?? []).filter((p) => !france || !PETITE_COURONNE.has(p.code));

const nombreValide = (v: number | null | undefined): v is number => v != null && Number.isFinite(v);

/** Cumul (pluie) ou valeur la plus forte (la plus basse pour les minimales) de la période, sans arrondi. */
function bilan(col: ColonneTableau, valeurs: number[]): number {
  if (col.id === 'pluie') return valeurs.reduce((a, b) => a + b, 0);
  return col.id === 'tn' ? Math.min(...valeurs) : Math.max(...valeurs);
}

/**
 * Lignes du tableau. « Grandes villes d'abord » : les plus peuplées, puis les valeurs les plus fortes ; le lieu le plus touché de chaque
 * colonne garde toujours sa ligne, même quand le nombre de lignes est limité. `nombre` = 0 : toutes.
 * `depSeul` : carte d'un seul département (son numéro n'est pas répété à chaque ligne).
 */
export function lignesChamps(jours: JourTableau[], theme: ThemeChamp, ordre: OrdreTableau, nombre: number, france: boolean, depSeul: string | null = null): LigneChamps[] {
  const colonnes = colonnesDuTheme(theme);
  const parJour = jours.map((j) => new Map(pointsUtiles(j.points, france).map((p) => [p.code, p])));
  const codes = [...new Set(parJour.flatMap((m) => [...m.keys()]))];
  const lignes = codes
    .map((code) => {
      const dep = france ? code : depSeul ? null : (parJour.find((m) => m.has(code))!.get(code)!.dep ?? null);
      const villes = [...new Set(parJour.flatMap((m) => m.get(code)?.nom ?? []))];
      const rangsFrance = villes.map((v) => VILLES_DE_FRANCE.indexOf(v)).filter((r) => r >= 0);
      // Grande ville : seulement si toutes les valeurs de la ligne viennent d'elle.
      const enVille = !france || (villes.length === 1 && rangsFrance.length === 1);
      const departement = DEPARTEMENTS_FR[code] ?? code;
      const nom = enVille ? (villes[0] ?? code) : departement;
      const detail = !france ? null : enVille ? (departement === nom ? null : departement) : villes.join(' puis ') || null;
      // Force de la ligne pour chaque colonne : plus elle est grande, plus la valeur est marquante (minimales : la plus froide).
      const forces = colonnes.map((c) => {
        const v = parJour.map((m) => (m.has(code) ? c.valeur(m.get(code)!) : null)).filter(nombreValide);
        return v.length ? bilan(c, v) * (c.id === 'tn' ? -1 : 1) : -Infinity;
      });
      return {
        code,
        nom,
        detail,
        dep,
        forces,
        rang: france ? Math.min(Infinity, ...rangsFrance) : rangGrandeVille(nom, depSeul ?? dep ?? ''),
        jours: parJour.map((m) =>
          colonnes.map((c): CelluleTableau | null => {
            const p = m.get(code);
            const v = p ? c.valeur(p) : null;
            // « + 0 » : jamais de « -0 ».
            return p && nombreValide(v) ? { valeur: arrondiCarte(v, c.unite) + 0, heure: c.heure?.(p) ?? null } : null;
          })
        ),
      };
    })
    .filter((l) => l.jours.some((j) => j.some(Boolean)));

  type L = (typeof lignes)[number];
  const parNom = (a: L, b: L) => a.nom.localeCompare(b.nom, 'fr');
  const parForce = (a: L, b: L) => {
    for (let i = 0; i < a.forces.length; i++) if (a.forces[i] !== b.forces[i]) return b.forces[i] > a.forces[i] ? 1 : -1;
    return parNom(a, b);
  };
  const parRang = (a: L, b: L) => (a.rang === b.rang ? parForce(a, b) : a.rang < b.rang ? -1 : 1);
  const tri = ordre === 'valeurs' ? parForce : parRang;
  let gardees = [...lignes].sort(tri);
  if (nombre > 0 && gardees.length > nombre) {
    const obligees = new Set(
      colonnes.flatMap((_, i) => {
        const max = Math.max(...lignes.map((l) => l.forces[i]));
        return Number.isFinite(max) ? [lignes.filter((l) => l.forces[i] === max).sort(tri)[0].code] : [];
      })
    );
    const libres = gardees.filter((l) => !obligees.has(l.code)).slice(0, Math.max(0, nombre - obligees.size));
    gardees = [...lignes.filter((l) => obligees.has(l.code)), ...libres].sort(tri);
  }
  if (ordre === 'alphabetique') gardees.sort(parNom);
  return gardees.map(({ code, nom, detail, dep, jours: j }) => ({ code, nom, detail, dep, jours: j }));
}

/**
 * Classement d'une grandeur sur toute la période (pluie : cumul des jours ; rafales et maxi : valeur la plus forte ; mini : la plus
 * basse), de la plus marquante à la moins marquante. France : les lieux sont les départements. Un cumul de pluie
 * demande une valeur chaque jour ; les extrêmes comptent aussi les lieux absents d'un des modèles.
 */
export function classementPeriode(jours: JourTableau[], id: IdColonne, france: boolean): PointTexte[] {
  const col = COLONNES[id];
  if (jours.length === 0 || jours.some((j) => !j.points)) return [];
  const parJour = jours.map((j) => new Map(pointsUtiles(j.points, france).map((p) => [p.code, p])));
  return [...new Map(parJour.flatMap((m) => [...m])).values()]
    .flatMap((p) => {
      const v = parJour.map((m) => (m.has(p.code) ? col.valeur(m.get(p.code)!) : null)).filter(nombreValide);
      return v.length > 0 && (id !== 'pluie' || v.length === jours.length) ? [{ lieu: france ? (DEPARTEMENTS_FR[p.code] ?? p.code) : (p.nom ?? p.code), brut: bilan(col, v) }] : [];
    })
    .sort((a, b) => (id === 'tn' ? a.brut - b.brut : b.brut - a.brut) || a.lieu.localeCompare(b.lieu, 'fr'))
    .map((p) => ({ lieu: p.lieu, valeur: arrondiCarte(p.brut, col.unite) + 0 }));
}

/** Jours du début de la planche qui ont tous des prévisions (la période du texte s'arrête au premier jour vide). */
export function joursDisponibles(jours: JourTableau[]): JourTableau[] {
  const vide = jours.findIndex((j) => !j.points?.length);
  return vide < 0 ? jours : jours.slice(0, vide);
}
