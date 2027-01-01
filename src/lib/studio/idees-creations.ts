/**
 * Idées de créations du tableau de bord, d'après la veille des autres sites météo (fichier idees-posts/veille.json) :
 * seulement le nombre d'articles par thème, jamais leurs titres. Chaque thème dont on parle propose les cartes du Studio
 * qui y répondent, en commençant par celles des sujets du jour.
 */
import type { ThemeIdee } from '@/lib/carte-meteo/idees-posts';
import type { IdCarte, Sujet } from '@/lib/carte-meteo/studio-presse';
import { THEMES_DES_CARTES, type ThemePresse } from '@/lib/carte-meteo/themes-presse';

export interface VeilleThemes {
  maj: string;
  sites: number;
  articles: number;
  articles_po: number;
  france: Partial<Record<ThemeIdee, number>>;
  po: Partial<Record<ThemeIdee, number>>;
}

const THEMES: Record<ThemeIdee, { nom: string; icone: string; presse: ThemePresse; cartes: IdCarte[] }> = {
  neige: { nom: 'Neige', icone: '🌨️', presse: 'neige', cartes: ['neige-semaine', 'neige-stations', 'pluie-neige', 'derniere-neige', 'passe-prevision'] },
  vent: { nom: 'Vent et tempêtes', icone: '💨', presse: 'vent', cartes: ['tempete-europe', 'risque-tempete', 'rafales-jour', 'abri-vent', 'vent-routes'] },
  pluie: { nom: 'Pluie et orages', icone: '🌧️', presse: 'pluie', cartes: ['pluie-jour', 'pluie', 'pluies-extremes', 'aquaplanage'] },
  froid: { nom: 'Froid et gel', icone: '❄️', presse: 'froid', cartes: ['mini', 'verglas', 'gelee-blanche', 'sans-gel', 'passe-prevision'] },
  chaleur: { nom: 'Chaleur et douceur', icone: '🔥', presse: 'chaleur', cartes: ['maxi', 'tableau-j1-j0', 'ecart', 'premier-40', 'passe-prevision'] },
  secheresse: { nom: 'Sécheresse et eau', icone: '🏜️', presse: 'secheresse', cartes: ['sans-pluie', 'pluie-manque', 'sols', 'nappes'] },
  feu: { nom: 'Feux de forêt', icone: '🚒', presse: 'secheresse', cartes: ['sans-pluie', 'sols', 'pluie-manque'] },
  mer: { nom: 'Mer et vagues', icone: '🌊', presse: 'mer', cartes: ['vagues-france', 'vent-littoral', 'vagues', 'temperature-mer'] },
  records: { nom: 'Records', icone: '🏆', presse: 'records', cartes: ['record-maxi-jour', 'record-mini-jour', 'palmares'] },
  soleil: { nom: 'Soleil et ciel', icone: '☀️', presse: 'soleil', cartes: ['soleil', 'soleil-week-end', 'brouillard', 'ciel-gris'] },
};

export interface IdeeCreation {
  theme: ThemeIdee;
  nom: string;
  icone: string;
  /** Articles récents des autres sites sur ce thème. */
  articles: number;
  /** Dont ceux qui citent les Pyrénées-Orientales. */
  po: number;
  /** Cartes à créer (3 au plus) ; la première vient des sujets du jour quand il y en a une. */
  cartes: IdCarte[];
}

const H = 3_600_000;

/** Veille lisible et récente (12 h au plus, comme pour les idées de posts) ; null sinon. */
export function lireVeilleThemes(brut: unknown, maintenant: number): VeilleThemes | null {
  const v = brut as VeilleThemes | null;
  return v && v.france && v.po && typeof v.maj === 'string' && maintenant - Date.parse(v.maj) < 12 * H ? v : null;
}

/** Thèmes dont parlent les autres sites, du plus cité au moins cité ; les thèmes cités dans le 66 passent devant à nombre égal. */
export function ideesCreations(v: VeilleThemes | null, sujets: Pick<Sujet, 'carte'>[] = []): IdeeCreation[] {
  if (!v) return [];
  return (Object.keys(THEMES) as ThemeIdee[])
    .map((t): IdeeCreation => {
      const d = THEMES[t];
      const duJour = sujets.map((s) => s.carte).filter((c): c is IdCarte => !!c && c !== 'retro' && THEMES_DES_CARTES[c]?.includes(d.presse));
      return { theme: t, nom: d.nom, icone: d.icone, articles: v.france[t] ?? 0, po: v.po[t] ?? 0, cartes: [...new Set([...duJour.slice(0, 1), ...d.cartes])].slice(0, 3) };
    })
    .filter((i) => i.articles > 0)
    .sort((a, b) => b.articles - a.articles || b.po - a.po);
}
