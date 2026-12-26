import { nombre, typographieFr } from './affiche-textes';
import { MOIS_FR } from './bilans-temperature';
import { nomStation } from './fiche-climat';
import { distanceKm } from './radar';
import { depStation } from './stations-bilan';

/** « Palmarès des températures » : les plus hautes (ou les plus basses) jamais mesurées un mois donné, préparé chaque matin sur le VPS (scripts/palmares). */
export type SensPalmares = 'x' | 'n';
/** Valeur, jour (AAAAMMJJ), poste, médiane des autres stations du département ce jour-là, et leur nombre. */
export type BrutPalmares = [v: number, jour: string, poste: string, reference: number | null, autres: number];
export interface FichierPalmares {
  /** Dernier jour des fichiers officiels. */
  fin: string;
  stations: Record<string, [nom: string, lat: number, lon: number, alt: number]>;
  x: Record<string, BrutPalmares[]>;
  n: Record<string, BrutPalmares[]>;
}
export interface LignePalmares {
  v: number;
  /** AAAA-MM-JJ. */
  jour: string;
  nom: string;
  dep: string;
  alt: number;
  /** Mesure du direct, de la veille ou du jour même. */
  recente?: boolean;
  rang?: number;
}
/** `recentes` : mesures du direct ; `veille` : date à partir de laquelle une ligne des fichiers officiels est de l'actualité. */
export interface OptionsPalmares { sens: SensPalmares; nb: number; deps: ReadonlySet<string> | null; depuis: number; /** Une seule ligne par ville. */ unique: boolean; altMax: number | null }
export const NB_PALMARES = [5, 10, 12, 15, 20];

/**
 * Protection contre les fausses valeurs. Une maximale est gardée si elle dépasse de 6° au plus la médiane des autres stations de son
 * département ce jour-là, ou si une station à moins de 60 km, même d'un autre département, a mesuré presque autant (foehn d'une seule
 * vallée). Un trou à froid comme Mouthe descend bien plus bas que ses voisines : la tolérance est plus large pour les minimales. Une valeur
 * que rien ne confirme (seule station du département, le plus souvent avant 1950) n'est pas montrée.
 */
const TOLERANCE = { x: 6, n: 18 } as const;
const VOISINE = { km: 60, x: 3, n: 6 } as const;
/** Au-dessus, ce sont des sommets et non des lieux habités : le froid de l'Aiguille du Midi ne se compare pas à celui des vallées. */
export const ALTITUDE_MAX = 2200;
const proche = (b: BrutPalmares, sens: SensPalmares) => b[3] != null && b[4] >= 2 && Math.abs(b[0] - b[3]) <= TOLERANCE[sens];

/** Noms coupés à 15 lettres ou suivis d'un sigle dans les fichiers (« MORBIER SA », « MELUN - EN », « OLORON-STE-MARI »). */
const NOMS: [RegExp, string][] = [[/^Oloron.*/, 'Oloron-Sainte-Marie'], [/^Besse-et.*/, 'Besse'], [/^Saint.Christol-les-Ales/, 'Saint-Christol-lez-Alès'], [/^Saint.Gery$/, 'Saint-Géry'], [/^Val.d.Is[eè]re.*/, 'Val-d’Isère'], [/^Mauleon-Lichar/, 'Mauléon-Licharre'], [/^Nevache/, 'Névache'], [/^Saint /, 'Saint-'], [/^Saint-Laurent.Cerd.*/, 'Saint-Laurent-de-Cerdans'], [/^Rivesaltes École.*/, 'Rivesaltes']];
export const nomPalmares = (n: string) => NOMS.reduce((s, [a, b]) => s.replace(a, b), nomStation(n.replace(/[\s\-_/]+(SA|MF|EN|PC|GEND|CLIM|JOS|SAPC|RADOME|SATA|\(SATA\)|EDF([\s\-]\d+)?)$/i, '').trim()));
const iso = (d: string) => `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}`;
/** Communes de la même ville, pour « une seule ligne par ville ». */
const cleLieu = (l: LignePalmares) => `${l.dep}|${l.nom}`;

/** Les `nb` premières valeurs, et les mesures récentes qui n'y entrent pas (la plus forte seulement), à écrire sous le palmarès. */
export function palmares(f: FichierPalmares, o: OptionsPalmares, recentes: LignePalmares[] = [], veille = '9999'): { lignes: LignePalmares[]; hors: LignePalmares | null } {
  const signe = o.sens === 'x' ? 1 : -1;
  const altMax = o.altMax ?? ALTITUDE_MAX;
  const parJour = new Map<string, { v: number; poste: string }[]>();
  for (const l of Object.values(f[o.sens])) for (const b of l) parJour.set(b[1], [...(parJour.get(b[1]) ?? []), { v: b[0], poste: b[2] }]);
  const confirmee = (b: BrutPalmares) => {
    const s = f.stations[b[2]];
    return proche(b, o.sens) || parJour.get(b[1])!.some((x) => {
      const w = f.stations[x.poste];
      return x.poste !== b[2] && !!w && Math.abs(x.v - b[0]) <= VOISINE[o.sens] && distanceKm(s[1], s[2], w[1], w[2]) <= VOISINE.km;
    });
  };
  const toutes: LignePalmares[] = [];
  for (const [fichier, l] of Object.entries(f[o.sens])) {
    for (const b of l) {
      const s = f.stations[b[2]];
      if (!s) continue;
      // La Corse est rangée sous le « 20 ».
      const dep = depStation(fichier, s[1]);
      if ((o.deps && !o.deps.has(dep)) || Number(b[1].slice(0, 4)) < o.depuis || s[3] > altMax || !confirmee(b)) continue;
      toutes.push({ v: b[0], jour: iso(b[1]), nom: nomPalmares(s[0]), dep, alt: s[3], ...(iso(b[1]) >= veille ? { recente: true } : {}) });
    }
  }
  const plusFort = (a: LignePalmares, b: LignePalmares) => signe * (b.v - a.v) || a.jour.localeCompare(b.jour) || a.nom.localeCompare(b.nom, 'fr');
  const vives = [...toutes.filter((t) => t.recente), ...recentes.filter((r) => (!o.deps || o.deps.has(r.dep)) && r.alt <= altMax && !toutes.some((t) => t.jour === r.jour && cleLieu(t) === cleLieu(r)))].sort(plusFort);
  const vues = new Set<string>();
  const lignes = [...toutes.filter((t) => !t.recente), ...vives].sort(plusFort).filter((l) => {
    const k = o.unique ? cleLieu(l) : `${cleLieu(l)}|${l.jour}`;
    if (vues.has(k)) return false;
    vues.add(k);
    return true;
  }).slice(0, o.nb).map((l, i, tous) => ({ ...l, rang: tous.findIndex((x) => x.v === l.v) + 1 }));
  return { lignes, hors: lignes.some((l) => l.recente) ? null : (vives[0] ?? null) };
}

export const degPalmares = (v: number) => `${nombre(v)}°C`;
export const datePalmares = (j: string) => `${Number(j.slice(8)) === 1 ? '1er' : Number(j.slice(8))} ${MOIS_FR[Number(j.slice(5, 7)) - 1]} ${j.slice(0, 4)}`;
const adjectif = (s: SensPalmares) => (s === 'x' ? 'élevées' : 'basses');
const enMois = (m: number) => `en ${MOIS_FR[m]}`;
export const titrePalmares = (s: SensPalmares, mois: number, lieu: string) => typographieFr(`Les températures les plus ${adjectif(s)} ${lieu} ${enMois(mois)}`);
export function sousPalmares(l: LignePalmares[], depuis: number, unique: boolean, s: SensPalmares): string {
  const premier = l.reduce((m, x) => (x.jour < m ? x.jour : m), l[0].jour).slice(0, 4);
  return typographieFr(`${unique ? (s === 'x' ? 'La plus haute de chaque ville' : 'La plus basse de chaque ville') : 'Un même lieu peut revenir plusieurs fois'}, ${depuis > 1900 ? `depuis ${depuis}` : `la plus ancienne en ${premier}`}`);
}
export const sourcePalmares = (f: Pick<FichierPalmares, 'fin'>, recent: boolean) =>
  typographieFr(`Source : Météo-France, relevés quotidiens de toutes les stations jusqu’au ${datePalmares(f.fin)}${recent ? ', puis mesures en direct, provisoires' : ''}. Valeurs douteuses ou isolées écartées.`);
export const quandPalmares = (l: LignePalmares) => `le ${datePalmares(l.jour)}`;
export function textePalmares(l: LignePalmares[], hors: LignePalmares | null, s: SensPalmares, mois: number, lieu: string, source: string): string {
  const icone = s === 'x' ? '🔥' : '❄️';
  return typographieFr([
    `${icone} ${titrePalmares(s, mois, lieu)}`,
    `🏆 ${degPalmares(l[0].v)} à ${l[0].nom} (${l[0].dep}), ${quandPalmares(l[0])}`,
    l.slice(1).map((x) => `${x.rang}. ${degPalmares(x.v)} : ${x.nom} (${x.dep}), ${quandPalmares(x)}${x.recente ? ' 🆕 valeur provisoire' : ''}`).join('\n'),
    hors ? `👉 À comparer : ${degPalmares(hors.v)} à ${hors.nom} (${hors.dep}), ${quandPalmares(hors)}, valeur provisoire.` : '',
    source,
  ].filter(Boolean).join('\n\n'));
}
