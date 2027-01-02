import { nombre, typographieFr } from './affiche-textes';
import { MOIS_FR } from './bilans-temperature';
import { nomStation } from './fiche-climat';
import { distanceKm } from './radar';
import { depPoste, depStation } from './stations-bilan';

/** « Palmarès des températures » : les plus hautes (ou les plus basses) jamais mesurées un mois donné, préparé chaque matin sur le VPS (scripts/palmares). */
export type SensPalmares = 'x' | 'n';
/** Valeur, jour (AAAAMMJJ), poste, médiane des autres stations du département ce jour-là, et leur nombre. */
export type BrutPalmares = [v: number, jour: string, poste: string, reference: number | null, autres: number];
export interface FichierPalmares {
  /** Dernier jour des fichiers officiels. */
  fin: string;
  stations: Record<string, [nom: string, lat: number, lon: number, alt: number]>;
  /** Les 60 premières valeurs de chaque département, une par station et par jour. */
  x: Record<string, BrutPalmares[]>;
  n: Record<string, BrutPalmares[]>;
  /** Le record de chacune des 30 premières stations de chaque département. */
  xs?: Record<string, BrutPalmares[]>;
  ns?: Record<string, BrutPalmares[]>;
}
/** Tranches préparées sur le VPS (scripts/palmares) : altitude au plus et première année. */
export const ALTITUDES_PALMARES: [number, string][] = [[2200, 'Toutes les stations'], [1500, 'Sans la haute montagne (1 500 m au plus)'], [800, 'Sans la montagne (800 m au plus)'], [300, 'Plaine seulement (300 m au plus)']];
export const DEBUTS_PALMARES = [0, 1950, 1980, 2000, 2010];
const NB_VALEURS = 60, NB_STATIONS = 30;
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
 * vallée). Un trou à froid comme Mouthe descend bien plus bas que ses voisines : la tolérance est plus large pour les minimales, surtout en montagne. Une valeur
 * que rien ne confirme (seule station du département, le plus souvent avant 1950) n'est pas montrée.
 */
const tolerance = (sens: SensPalmares, alt: number) => (sens === 'x' ? 6 : alt > 800 ? 18 : 10);
const VOISINE = { km: 60, x: 3, n: 6 } as const;
/** Au-dessus, ce sont des sommets et non des lieux habités : le froid de l'Aiguille du Midi ne se compare pas à celui des vallées. */
export const ALTITUDE_MAX = 2200;
const proche = (b: BrutPalmares, sens: SensPalmares, alt: number) => b[3] != null && b[4] >= 2 && Math.abs(b[0] - b[3]) <= tolerance(sens, alt);

/** Noms coupés à 15 lettres ou suivis d'un sigle dans les fichiers (« MORBIER SA », « MELUN - EN », « OLORON-STE-MARI »). */
const NOMS: [RegExp, string][] = [[/^Rodes Moulin.*/i, 'Rodès'], [/^Maury Rue.*/i, 'Maury'], [/^Le Soler Lot.*/i, 'Le Soler'], [/^Prats-(Moll|de-Mollo).*/i, 'Prats-de-Mollo'], [/^Latour-Bas-Elne.*/i, 'Latour-Bas-Elne'], [/^Rivesaltes Ecole.*/i, 'Rivesaltes'], [/^Le Tech[\s-]la Llau.*/i, 'Le Tech'], [/^Oloron.*/, 'Oloron-Sainte-Marie'], [/^Besse-et.*/, 'Besse'], [/^Saint.Christol-les-Ales/, 'Saint-Christol-lez-Alès'], [/^Saint.Gery$/, 'Saint-Géry'], [/^Val.d.Is[eè]re.*/, 'Val-d’Isère'], [/^Mauleon-Lichar/, 'Mauléon-Licharre'], [/^Font.Romeu.*/, 'Font-Romeu'], [/^Canigou.Nivose/, 'Canigou'], [/^Nevache/, 'Névache'], [/^Saint /, 'Saint-'], [/^Saint-Laurent.Cerd.*/, 'Saint-Laurent-de-Cerdans'], [/^Rivesaltes École.*/, 'Rivesaltes']];
export const nomPalmares = (n: string) => NOMS.reduce((s, [a, b]) => s.replace(a, b), nomStation(n.replace(/[\s\-_/]+(SA|MF|EN|PC|AERO|GEND|CLIM|JOS|SAPC|RADOME|SATA|\(SATA\)|EDF([\s\-]\d+)?)$/i, '').trim()));
const iso = (d: string) => `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}`;
/** Communes de la même ville, pour « une seule ligne par ville ». */
const cleLieu = (l: LignePalmares) => `${l.dep}|${l.nom.normalize('NFD').replace(/[^a-z]/gi, '').toLowerCase()}`;

/** Valeurs de chaque département ; avec `records`, aussi le record de chacune de ses 30 premières stations (une valeur par station et par jour). */
const listesPalmares = (f: FichierPalmares, sens: SensPalmares, records: Record<string, BrutPalmares[]> | undefined) =>
  Object.entries(f[sens]).map(([dep, l]) => [dep, [...new Map([...l, ...(records?.[dep] ?? [])].map((b) => [`${b[1]}|${b[2]}`, b])).values()]] as const);

/** Une valeur est-elle confirmée ce jour-là par les autres stations du département ou par une voisine ? */
function confirmation(f: FichierPalmares, sens: SensPalmares, donnees: ReturnType<typeof listesPalmares>) {
  const parJour = new Map<string, { v: number; poste: string }[]>();
  for (const [, l] of donnees) for (const b of l) parJour.set(b[1], [...(parJour.get(b[1]) ?? []), { v: b[0], poste: b[2] }]);
  return (b: BrutPalmares) => {
    const s = f.stations[b[2]];
    return proche(b, sens, s[3]) || parJour.get(b[1])!.some((x) => {
      const w = f.stations[x.poste];
      return x.poste !== b[2] && !!w && Math.abs(x.v - b[0]) <= VOISINE[sens] && distanceKm(s[1], s[2], w[1], w[2]) <= VOISINE.km;
    });
  };
}

/** Les `nb` premières valeurs, et les mesures récentes qui n'y entrent pas (la plus forte seulement), à écrire sous le palmarès. */
export function palmares(f: FichierPalmares, o: OptionsPalmares, recentes: LignePalmares[] = [], veille = '9999'): { lignes: LignePalmares[]; hors: LignePalmares | null } {
  const signe = o.sens === 'x' ? 1 : -1;
  const altMax = o.altMax ?? ALTITUDE_MAX;
  // Une ligne par ville : aussi le record de chaque station, sinon les 60 premières valeurs peuvent venir de quelques stations seulement.
  const records = o.unique ? f[`${o.sens}s`] : undefined;
  const donnees = listesPalmares(f, o.sens, records);
  const confirmee = confirmation(f, o.sens, donnees);
  const toutes: LignePalmares[] = [];
  // Dernière valeur de la liste d'un département : au-delà, d'autres valeurs plus fortes ne sont pas dans le fichier, le rang serait faux.
  const limites = new Map<string, number>();
  for (const [fichier, l] of donnees) {
    const [liste, plein] = records ? [records[fichier] ?? [], NB_STATIONS] : [f[o.sens][fichier], NB_VALEURS];
    if (liste.length >= plein) limites.set(fichier, liste[liste.length - 1][0]);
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
  const classable = (l: LignePalmares) => {
    const limite = limites.get(/^2[AB]$/.test(l.dep) ? '20' : l.dep);
    return limite === undefined || signe * (l.v - limite) >= 0;
  };
  const vues = new Set<string>();
  const lignes = [...toutes.filter((t) => !t.recente), ...vives.filter(classable)].sort(plusFort).filter((l) => {
    const k = o.unique ? cleLieu(l) : `${cleLieu(l)}|${l.jour}`;
    if (vues.has(k)) return false;
    vues.add(k);
    return true;
  }).slice(0, o.nb).map((l, i, tous) => ({ ...l, rang: tous.findIndex((x) => x.v === l.v) + 1 }));
  return { lignes, hors: lignes.some((l) => l.recente) ? null : (vives[0] ?? null) };
}

/** Record d'un département : la valeur, la station et sa position. */
export interface RecordDepartement extends LignePalmares {
  lat: number;
  lon: number;
  /** Nom de la station dans les fichiers de Météo-France (« ESSEY-ET-MAIZE. »). */
  brut: string;
}

/**
 * Record absolu de chaque département sur l'année : la plus forte (ou la plus basse) des valeurs confirmées des douze fichiers mensuels,
 * avec les mêmes protections que le palmarès. À égalité, la première date. Les stations corses sont rangées d'après leur commune.
 */
export function recordsDepartements(fichiers: FichierPalmares[], sens: SensPalmares, altMax = ALTITUDE_MAX, depuis = 0): Record<string, RecordDepartement> {
  const signe = sens === 'x' ? 1 : -1;
  const meilleurs: Record<string, RecordDepartement> = {};
  for (const f of fichiers) {
    const donnees = listesPalmares(f, sens, f[`${sens}s`]);
    const confirmee = confirmation(f, sens, donnees);
    for (const [, l] of donnees) {
      for (const b of l) {
        const s = f.stations[b[2]];
        if (!s || Number(b[1].slice(0, 4)) < depuis || s[3] > altMax || !confirmee(b)) continue;
        const dep = depPoste(b[2]);
        const jour = iso(b[1]);
        const m = meilleurs[dep];
        if (!m || signe * (b[0] - m.v) > 0 || (b[0] === m.v && jour < m.jour)) meilleurs[dep] = { v: b[0], jour, nom: nomPalmares(s[0]), dep, alt: s[3], lat: s[1], lon: s[2], brut: s[0] };
      }
    }
  }
  return meilleurs;
}

export const degPalmares = (v: number) => `${nombre(v)}°C`;
export const datePalmares = (j: string) => `${Number(j.slice(8)) === 1 ? '1er' : Number(j.slice(8))} ${MOIS_FR[Number(j.slice(5, 7)) - 1]} ${j.slice(0, 4)}`;
const adjectif = (s: SensPalmares) => (s === 'x' ? 'élevées' : 'basses');
const enMois = (m: number) => `en ${MOIS_FR[m]}`;
export const titrePalmares = (s: SensPalmares, mois: number, lieu: string) => typographieFr(`Les températures les plus ${adjectif(s)} ${lieu} ${enMois(mois)}`);
export function sousPalmares(l: LignePalmares[], depuis: number, unique: boolean, s: SensPalmares, alt = ALTITUDE_MAX): string {
  const premier = l.reduce((m, x) => (x.jour < m ? x.jour : m), l[0].jour).slice(0, 4);
  return typographieFr(`${unique ? (s === 'x' ? 'La plus haute de chaque ville' : 'La plus basse de chaque ville') : 'Un même lieu peut revenir plusieurs fois'}, ${depuis > 1900 ? `depuis ${depuis}` : `la plus ancienne en ${premier}`}${alt < ALTITUDE_MAX ? `, stations à ${alt} m d’altitude au plus` : ''}`);
}
export const sourcePalmares = (f: Pick<FichierPalmares, 'fin'>, recent: boolean) =>
  typographieFr(`Source : Météo-France, relevés quotidiens de toutes les stations jusqu’au ${datePalmares(f.fin)}${recent ? ', puis mesures en direct, provisoires' : ''}. Valeurs douteuses ou isolées écartées.`);
export const quandPalmares = (l: LignePalmares) => `le ${datePalmares(l.jour)}`;
export function textePalmares(l: LignePalmares[], hors: LignePalmares | null, s: SensPalmares, mois: number, lieu: string, source: string): string {
  const icone = s === 'x' ? '🔥' : '❄️';
  return typographieFr([
    `${icone} ${titrePalmares(s, mois, lieu)}`,
    `🏆 ${degPalmares(l[0].v)} à ${l[0].nom}, ${quandPalmares(l[0])}`,
    l.slice(1).map((x) => `${x.rang}. ${degPalmares(x.v)} : ${x.nom}, ${quandPalmares(x)}${x.recente ? ' 🆕 valeur provisoire' : ''}`).join('\n'),
    hors ? `👉 À comparer : ${degPalmares(hors.v)} à ${hors.nom}, ${quandPalmares(hors)}, valeur provisoire.` : '',
    source,
  ].filter(Boolean).join('\n\n'));
}
