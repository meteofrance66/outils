/**
 * Affiche « Pleine Lune » : la prochaine pleine Lune, son nom, l'heure de son lever dans les villes de la zone le soir à conseiller,
 * et le ciel prévu à ce moment quand la date est à portée des prévisions. Calcul pur : le serveur fournit les données.
 */
import type { CasesClimat } from './fiche-climat';

export interface VilleLune {
  nom: string;
  /** Heure de Paris du lever, « 17h42 ». */
  heure: string;
  /** Instant du lever (ISO), pour trier. */
  lever: string;
  /** « le nord-est », « l’est », « le sud-est ». */
  direction: string;
  /** Nébulosité moyenne (%) prévue pendant les 3 heures qui suivent le lever ; null hors de portée des prévisions. */
  nuages: number | null;
}

export interface PleineLune {
  /** Instant exact de la pleine Lune (ISO) et son heure de Paris. */
  instant: string;
  heure: string;
  /** « dans la nuit de mardi 12 à mercredi 13 janvier », « ce mardi 12 janvier ». */
  quand: string;
  /** Le soir à conseiller (AAAA-MM-JJ) et son écriture, « mardi 12 janvier ». */
  soir: string;
  soirTexte: string;
  annee: number;
  /** Distance Terre-Lune (km, arrondie à la centaine). */
  km: number;
  /** La plus proche (« grande ») ou la plus lointaine (« petite ») de l'année. */
  rang: 'grande' | 'petite' | '';
  /** Nom traditionnel : « Lune du Loup », « Lune bleue »… */
  nom: string;
  /** Éclipse de Lune visible cette nuit-là, à annoncer autrement. */
  eclipse: string;
  /** « en France », « dans les Pyrénées-Orientales »… */
  chez: string;
  villes: VilleLune[];
  /** Vrai quand la nébulosité est prévue pour ce soir-là. */
  meteo: boolean;
}

const MOIS = 'janvier février mars avril mai juin juillet août septembre octobre novembre décembre'.split(' ');

/** Le ciel en un mot, d'après la nébulosité (%). */
export function cielLune(nuages: number | null): { mot: string; couleur: string } | null {
  if (nuages == null) return null;
  if (nuages < 30) return { mot: 'Dégagé', couleur: '#7ee2a8' };
  if (nuages < 70) return { mot: 'Éclaircies', couleur: '#ffd27a' };
  return { mot: 'Couvert', couleur: '#a9b4c8' };
}

/** « La plus grande pleine Lune de 2027 », « Pleine Lune d’avril ». */
export function titrePleineLune(l: PleineLune): string {
  if (l.rang) return `La plus ${l.rang} pleine Lune de ${l.annee}`;
  const m = MOIS[Number(l.soir.slice(5, 7)) - 1];
  return `Pleine Lune ${/^[ao]/.test(m) ? 'd’' : 'de '}${m}`;
}

export function sousPleineLune(l: PleineLune): string {
  return `${l.nom}, ${l.soirTexte} au soir : l’heure de son lever ${l.chez}`;
}

export function sourcePleineLune(l: PleineLune): string {
  return `Astronomy Engine${l.meteo ? ', Open-Meteo' : ''}. Horizon plat : une montagne retarde le lever. Lune : NASA/GSFC/ASU`;
}

const espaces = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

/** Le ciel le plus fréquent parmi les villes, pour la case « Le ciel ». */
function cielMajoritaire(l: PleineLune): string | null {
  const mots = l.villes.map((v) => cielLune(v.nuages)?.mot).filter((m): m is string => !!m);
  if (!mots.length) return null;
  const n = new Map<string, number>();
  for (const m of mots) n.set(m, (n.get(m) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1])[0][0];
}

export function casesPleineLune(l: PleineLune): CasesClimat {
  const ciel = cielMajoritaire(l);
  const premiere = l.villes[0];
  return {
    annee: [
      { nom: 'Pleine à', valeur: l.heure, detail: l.quand.replace(/^ce /, ''), ton: 'soleil' },
      {
        nom: 'Distance',
        valeur: `${espaces(l.km)} km`,
        detail: l.rang === 'grande' ? 'la plus proche de l’année' : l.rang === 'petite' ? 'la plus lointaine de l’année' : 'de la Terre',
        ton: 'vent',
      },
      ciel
        ? { nom: 'Le ciel', valeur: ciel, detail: l.villes.length > 1 ? 'au lever, dans la plupart des villes' : 'au lever de la Lune', ton: ciel === 'Dégagé' ? 'soleil' : ciel === 'Couvert' ? 'vent' : 'pluie' }
        : { nom: 'Regardez vers', valeur: premiere ? premiere.direction.replace(/^l[’']|^le /, '').replace(/^./, (c) => c.toUpperCase()) : 'L’est', detail: 'au lever de la Lune', ton: 'pluie' },
    ],
    jours: [],
    records: [],
  };
}

/** Texte à publier avec l'affiche. */
export function textePleineLune(l: PleineLune): string {
  const debut = l.rang
    ? `🌕 ${titrePleineLune(l)}, c’est ${l.quand} ! Elle sera à environ ${espaces(l.km)} km de la Terre.`
    : `🌕 ${titrePleineLune(l)}, ${l.nom === 'Lune bleue' ? 'une' : 'la'} ${l.nom}, ${l.quand} !`;
  // France : les villes de lune.py, d'un bout à l'autre du pays ; ailleurs, les 5 premières.
  const choisies = l.villes.filter((x) => ['Paris', 'Strasbourg', 'Lyon', 'Bordeaux', 'Marseille'].includes(x.nom));
  const v = (l.villes.length > 6 && choisies.length >= 4 ? choisies : l.villes.slice(0, 5)).map((x) => `${x.heure} à ${x.nom}`);
  const liste = v.length > 1 ? `${v.slice(0, -1).join(', ')} et ${v[v.length - 1]}` : v[0];
  const ciel = cielMajoritaire(l);
  const meteo = ciel === 'Dégagé' ? ' Le ciel devrait être dégagé au bon moment.' : ciel === 'Couvert' ? ' Les nuages risquent de la cacher : croisez les doigts.' : ciel ? ' Quelques nuages sont prévus, elle jouera à cache-cache.' : '';
  return [
    `${debut}`,
    '',
    `Elle est exactement pleine à ${l.heure}. Regardez vers ${l.villes[0]?.direction ?? 'l’est'} ${l.soirTexte} au soir : elle se lève à ${liste}.${meteo}`,
    '',
    'Derrière une montagne, elle apparaît plus tard. D’où allez-vous la regarder ? 👇',
  ].join('\n');
}
