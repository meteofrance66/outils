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

/** Dernier jour du mois, sauf en décembre : le 30, pour laisser la place au réveillon. */
const finDeMois = (an: number, mois: number) => (mois === 12 ? `${an}-12-30` : new Date(Date.UTC(an, mois, 0)).toISOString().slice(0, 10));
/** Un quiz à la fin de chaque mois sur Météo Pays Catalan ; en décembre, celui des évènements marquants de l'année. */
function quizDuMois(an: number, mois: number): PostPrevu[] {
  const date = finDeMois(an, mois);
  const annee = mois === 12;
  const nom = new Date(`${date}T12:00:00Z`).toLocaleDateString('fr-FR', { month: 'long', timeZone: 'UTC' });
  const quoi = annee ? `les évènements marquants de ${an}` : `la météo ${/^[ao]/.test(nom) ? 'd’' : 'de '}${nom}`;
  const lien = `/outils/le-66-en-chiffres/?sujet=quiz&periode=${annee ? 'annee' : 'mois'}`;
  const outil = `Le 66 en chiffres → Quiz du mois${annee ? ', Année en cours' : ''}`;
  return [
    { date, page: '66', heure: '10h00', genre: 'Quiz', titre: `Quiz : ${quoi} dans le 66`, outil: `${outil}, Les questions`, lien, note: `Préparez aussi l’image des réponses en même temps.${annee ? ' Ajoutez votre question sur l’évènement de l’année (tempête, neige, crue…) : « ✍️ Ajouter votre question ».' : ''}` },
    { date, page: '66', heure: '19h00', genre: 'Quiz', titre: `Quiz : les réponses ${annee ? `pour ${an}` : `${/^[ao]/.test(nom) ? 'd’' : 'de '}${nom}`}`, outil: `${outil}, Les réponses`, lien: `${lien}&moment=reponse` },
  ];
}
export const QUIZ: PostPrevu[] = [...quizDuMois(2026, 12), ...Array.from({ length: 12 }, (_, i) => quizDuMois(2027, i + 1)).flat()];
const heure = (p: PostPrevu) => parseFloat(p.heure.replace('h', '.'));
/** Triés par date, puis par page et par heure. */
export const PLANNING = [...(donnees as PostPrevu[]), ...QUIZ].sort((a, b) => a.date.localeCompare(b.date) || a.page.localeCompare(b.page) || heure(a) - heure(b));
export const cleDuPost = (p: PostPrevu) => `${p.date}|${p.page}|${p.heure}${p.reserve ? '|reserve' : ''}`;

export type VuePlanning = 'semaine' | 'reserve' | 'quiz' | `${number}-${number}`;
/** Mois du planning, de « 2026-12 » à « 2027-02 » ; un mois qui n'a que son quiz n'a pas de bouton. */
export const MOIS_PLANNING = [...new Set((donnees as PostPrevu[]).filter((p) => !p.reserve).map((p) => p.date.slice(0, 7)))] as VuePlanning[];

/** Posts d'une vue, groupés par jour. « semaine » : aujourd'hui et les six jours suivants. */
export function joursDuPlanning(vue: VuePlanning, aujourdhui: string, posts = PLANNING): { date: string; posts: PostPrevu[] }[] {
  const fin = new Date(Date.parse(`${aujourdhui}T00:00:00Z`) + 6 * 864e5).toISOString().slice(0, 10);
  const garde = (p: PostPrevu) => {
    if (vue === 'reserve') return !!p.reserve;
    if (p.reserve) return false;
    if (vue === 'quiz') return p.genre === 'Quiz' && p.date >= aujourdhui;
    return vue === 'semaine' ? p.date >= aujourdhui && p.date <= fin : p.date.startsWith(vue);
  };
  const jours = new Map<string, PostPrevu[]>();
  for (const p of posts.filter(garde)) jours.set(p.date, [...(jours.get(p.date) ?? []), p]);
  return [...jours].map(([date, l]) => ({ date, posts: l }));
}
