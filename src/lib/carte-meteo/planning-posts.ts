import donnees from '@/data/planning-posts.json';

/** Post prévu à l'avance. « reserve » : souvenir de rechange, à sortir si un post prévu tombe à l'eau. */
export interface PostPrevu {
  date: string;
  page: '66' | 'france';
  heure: string;
  genre: string;
  titre: string;
  /** Où trouver l'image. */
  outil: string;
  lien?: string;
  texte?: string;
  note?: string;
  reserve?: boolean;
}

/** Triés par date, puis par page et par heure. */
export const PLANNING = donnees as PostPrevu[];
export const cleDuPost = (p: PostPrevu) => `${p.date}|${p.page}|${p.heure}${p.reserve ? '|reserve' : ''}`;

export type VuePlanning = 'semaine' | 'reserve' | `${number}-${number}`;
/** Mois du planning, de « 2026-12 » à « 2027-02 ». */
export const MOIS_PLANNING = [...new Set(PLANNING.filter((p) => !p.reserve).map((p) => p.date.slice(0, 7)))] as VuePlanning[];

/** Posts d'une vue, groupés par jour. « semaine » : aujourd'hui et les six jours suivants. */
export function joursDuPlanning(vue: VuePlanning, aujourdhui: string, posts = PLANNING): { date: string; posts: PostPrevu[] }[] {
  const fin = new Date(Date.parse(`${aujourdhui}T00:00:00Z`) + 6 * 864e5).toISOString().slice(0, 10);
  const garde = (p: PostPrevu) => {
    if (vue === 'reserve') return !!p.reserve;
    if (p.reserve) return false;
    return vue === 'semaine' ? p.date >= aujourdhui && p.date <= fin : p.date.startsWith(vue);
  };
  const jours = new Map<string, PostPrevu[]>();
  for (const p of posts.filter(garde)) jours.set(p.date, [...(jours.get(p.date) ?? []), p]);
  return [...jours].map(([date, l]) => ({ date, posts: l }));
}
