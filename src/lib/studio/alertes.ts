/**
 * Alertes en tête de la page des outils : la vigilance officielle de Météo-France (jamais une alerte décidée par nous),
 * regroupée par phénomène, pour le territoire choisi et pour la France. Chaque phénomène propose les cartes du Studio qui en parlent.
 */
import { DEPARTEMENTS_FR } from '@/lib/carte-meteo/departements-fr';
import type { IdCarte } from '@/lib/carte-meteo/studio-presse';
import { quandVigilance, type Vigilance } from '@/lib/carte-meteo/vigilance-officielle';

export interface DepAlerte {
  dep: string;
  nom: string;
  niveau: number;
  quand: string;
}
export interface PhenomeneAlerte {
  id: string;
  nom: string;
  icone: string;
  /** Niveau le plus fort (2 jaune, 3 orange, 4 rouge). */
  niveau: number;
  /** Départements concernés, du plus fort au moins fort. */
  deps: DepAlerte[];
  /** Créneau du premier département au niveau le plus fort. */
  quand: string;
  cartes: IdCarte[];
}

const PHENOMENES: Record<string, { icone: string; cartes: IdCarte[] }> = {
  '1': { icone: '💨', cartes: ['tempete-europe', 'vent-littoral', 'risque-tempete', 'rafales-jour', 'rafales-heures', 'abri-vent', 'vagues-france'] },
  '2': { icone: '🌧️', cartes: ['pluie-jour', 'pluie', 'aquaplanage', 'tempete-europe'] },
  '3': { icone: '⛈️', cartes: ['pluie-jour', 'pluie'] },
  '4': { icone: '🌊', cartes: ['pluie', 'pluie-totale'] },
  '5': { icone: '🌨️', cartes: ['neige-semaine', 'verglas', 'loi-montagne', 'pluie-neige', 'tempete-europe', 'passe-prevision'] },
  '6': { icone: '🔥', cartes: ['maxi', 'tableau-j1-j0', 'passe-prevision'] },
  '7': { icone: '❄️', cartes: ['mini', 'verglas', 'passe-prevision'] },
  '8': { icone: '🏔️', cartes: ['neige-stations', 'neige-semaine'] },
  '9': { icone: '🌊', cartes: ['vagues-france', 'vent-littoral', 'risque-tempete', 'rafales-jour'] },
};

export const COULEURS_VIGILANCE = ['', '#2fa84f', '#f2c400', '#ff8c00', '#e00020'];
export const NOMS_VIGILANCE = ['', 'verte', 'jaune', 'orange', 'rouge'];

/** Phénomènes en jaune ou plus dans les départements retenus, du plus grave au moins grave, puis du plus étendu. */
export function alertesDeZone(v: Vigilance | null, dans: (dep: string) => boolean): PhenomeneAlerte[] {
  if (!v) return [];
  const parId = new Map<string, PhenomeneAlerte>();
  for (const d of v.deps) {
    if (!dans(d.dep)) continue;
    for (const p of d.phenomenes) {
      if (p.niveau < 2) continue;
      const a = parId.get(p.id) ?? { id: p.id, nom: p.nom, icone: PHENOMENES[p.id]?.icone ?? '⚠️', niveau: 0, deps: [], quand: '', cartes: PHENOMENES[p.id]?.cartes ?? [] };
      parId.set(p.id, a);
      const quand = quandVigilance(p, v);
      a.deps.push({ dep: d.dep, nom: DEPARTEMENTS_FR[d.dep] ?? d.dep, niveau: p.niveau, quand });
      if (p.niveau > a.niveau) {
        a.niveau = p.niveau;
        a.quand = quand;
      }
    }
  }
  return [...parId.values()]
    .map((a) => ({ ...a, deps: a.deps.sort((x, y) => y.niveau - x.niveau || x.dep.localeCompare(y.dep)) }))
    .sort((a, b) => b.niveau - a.niveau || b.deps.filter((d) => d.niveau === b.niveau).length - a.deps.filter((d) => d.niveau === a.niveau).length);
}

/** « Vigilance orange vent violent : 57 départements » ; null sans vigilance jaune ou plus. */
export function titreAlertes(l: PhenomeneAlerte[]): string | null {
  const p = l[0];
  if (!p) return null;
  const n = p.deps.filter((d) => d.niveau === p.niveau).length;
  return `Vigilance ${NOMS_VIGILANCE[p.niveau]} ${p.nom} : ${n === 1 ? p.deps[0].nom : `${n} départements`}`;
}
