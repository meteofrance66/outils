import { DEPARTEMENTS_FR } from '@/lib/carte-meteo/departements-fr';
import { nombre, periode } from '@/lib/vagues/donnees';
import { caniculeDe, type IndicateursLieu } from './donnees';

/** Thèmes de l'outil : chacun donne une ou deux séries annuelles, dessinées en barres par dessin.ts. */
export type ThemeId = 'gel' | 'nuits' | 'chaleur' | 'canicule' | 'extremes' | 'rechauffement';

export interface Panneau {
  nom: string;
  /** Libellé sous le grand chiffre de l'année en cours. */
  court: string;
  precision: string;
  /** Unité des valeurs, au singulier et au pluriel (« jour », « jours ») ; vide pour des °C. */
  unite: [string, string];
  /** Barres qui montent depuis `base`, ou qui en descendent (froids extrêmes). Écarts : de part et d'autre de 0. */
  sens: 'haut' | 'bas' | 'ecart';
  base: number;
  valeurs: (number | null)[];
  /** Part la plus forte, dessinée dans la barre (« dont −5°C ou moins »). */
  fort?: (number | null)[];
  nomFort?: string;
  couleurs: [string, string];
  couleurFort?: string;
  /** Jour de la valeur (températures extrêmes), « 25 juillet ». */
  dates?: (string | null)[];
  /** °C : valeur avec une décimale. */
  degres: boolean;
  /** Décimales d'une valeur qui n'est pas en °C (aucune par défaut). */
  decimales?: number;
  /** Titre des moyennes par décennie, quand « JOURS PAR AN » ne convient pas (record d'une journée, plus longue période). */
  titreDecennies?: string;
}
export interface Fiche {
  annee: number;
  /** Lignes de la fiche affichée quand la vidéo arrive à cette année. */
  lignes: [string, string, string];
  froid: boolean;
}
export interface DonneesTheme {
  /** Thème de cet outil ou de celui des précipitations (src/lib/precipitations/themes.ts). */
  id: string;
  annees: number[];
  /** La dernière année n'est pas finie (jusqu'au jour `fin`). */
  partielle: boolean;
  fin: string;
  panneaux: Panneau[];
  fiches: Fiche[];
  titre: string;
  sousTitre: string;
  question: string;
  /** Message de fin : avant, maintenant. */
  bilan: string[];
  /** Série sans aucun jour (pas de nuit tropicale en montagne…) : message écrit dans le cadre vide. */
  vide?: string;
  sources: string[];
  froid: boolean;
}

export const THEMES: { id: ThemeId; nom: string; emoji: string }[] = [
  { id: 'gel', nom: 'Gelées', emoji: '❄️' },
  { id: 'nuits', nom: 'Nuits tropicales', emoji: '🌙' },
  { id: 'chaleur', nom: 'Fortes chaleurs', emoji: '☀️' },
  { id: 'canicule', nom: 'Canicules', emoji: '🔥' },
  { id: 'extremes', nom: 'Records de l’année', emoji: '🌡️' },
  { id: 'rechauffement', nom: 'Réchauffement', emoji: '📈' },
];

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
/** « 25 juillet » : jour `j` (1 = 1er janvier) de l'année `a`. */
export function jourMois(a: number, j: number): string {
  const d = new Date(Date.UTC(a, 0, j));
  return `${d.getUTCDate() === 1 ? '1er' : d.getUTCDate()} ${MOIS[d.getUTCMonth()]}`;
}
const dateJour = (n: number) => new Date(Date.UTC(1958, 0, 1 + n));
const deg = (v: number) => `${nombre(v)}°C`;
/** « +1,4°C », « −0,2°C », et « 0,0°C » sans signe quand l'écart arrondi est nul. */
const ecart = (v: number) => (Math.round(v * 10) === 0 ? `${nombre(0)}°C` : `${v > 0 ? '+' : ''}${nombre(v)}°C`);
export const accord = (v: number, u: [string, string]) => (Math.abs(v) >= 2 ? u[1] : u[0]);
const rien = (l: (number | null)[]) => l.every((v) => !v);
const moyenne = (l: (number | null)[]) => {
  const v = l.filter((x): x is number => x !== null);
  return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null;
};

/** Valeurs d'une période (années comprises), moyenne. */
function surPeriode(annees: number[], valeurs: (number | null)[], a: number, b: number) {
  return moyenne(valeurs.filter((_, i) => annees[i] >= a && annees[i] <= b));
}

const SOURCES = ['Météo-France, réanalyse SIM2 (Safran), grille de 8 km, Licence Ouverte. Températures de la journée, 1959 à aujourd’hui.'];

export function donneesTheme(id: ThemeId, lieu: IndicateursLieu, ville: { nom: string; dep: string }, a0: number, fin: string): DonneesTheme {
  const n = lieu.gel.length;
  const annees = Array.from({ length: n }, (_, i) => a0 + i);
  const derniere = annees[n - 1];
  const partielle = !fin.endsWith('-12-31');
  const complete = partielle ? derniere - 1 : derniere;
  const recent: [number, number] = [complete - 9, complete];
  const ancien: [number, number] = [1961, 1990];
  const ici = ville.nom;
  const finCourt = `${fin.slice(8, 10)}/${fin.slice(5, 7)}`;
  const note = partielle ? [`${derniere} : jusqu’au ${finCourt}.`] : [];

  /** Bilan avant / maintenant d'une série de jours. */
  const bilanJours = (valeurs: number[], u: [string, string]) => {
    const [x, y] = [surPeriode(annees, valeurs, ...ancien) ?? 0, surPeriode(annees, valeurs, ...recent) ?? 0];
    return [`${ancien[0]}-${ancien[1]} : ${nombre(x)} ${accord(x, u)} par an`, `${recent[0]}-${recent[1]} : ${nombre(y)} ${accord(y, u)} par an`];
  };
  /**
   * Les trois années les plus marquées. L'année en cours en fait partie : son total ne peut plus que monter. À égalité, la part la plus forte
   * départage (jours à −5°C, à 35°C), puis la première année garde le record.
   */
  const plusFortes = (valeurs: (number | null)[], departage?: (number | null)[], k = 3) =>
    annees
      .map((a, i) => ({ a, v: valeurs[i], f: departage?.[i] ?? 0 }))
      .filter((x): x is { a: number; v: number; f: number } => x.v !== null && x.v > 0)
      .sort((p, q) => q.v - p.v || q.f - p.f)
      .slice(0, k);

  if (id === 'gel') {
    const u: [string, string] = ['jour', 'jours'];
    const top = plusFortes(lieu.gel, lieu.gel5);
    return {
      id,
      annees,
      partielle,
      fin,
      panneaux: [{ nom: 'JOURS DE GEL', court: 'JOURS DE GEL', precision: 'minimale de 0°C ou moins', unite: u, sens: 'haut', base: 0, valeurs: lieu.gel, fort: lieu.gel5, nomFort: 'dont −5°C ou moins', couleurs: ['#bfe6ff', '#4fa3f7'], couleurFort: '#6673ee', degres: false }],
      fiches: top.map((x, k) => ({ annee: x.a, froid: true, lignes: [k ? `${k + 1}e ANNÉE LA PLUS GELÉE` : 'RECORD DE GEL', String(x.a), `${x.v} jours de gel, dont ${lieu.gel5[x.a - a0]} à −5°C ou moins`] })),
      titre: `{JOURS DE GEL} ${aVilleMaj(ici)}`,
      sousTitre: `Minimale de 0°C ou moins, chaque année depuis ${a0}`,
      question: top[0] ? `Vous souvenez-vous de l’hiver {${top[0].a}} ?` : 'Il gèle encore souvent chez vous ?',
      bilan: bilanJours(lieu.gel, u),
      vide: rien(lieu.gel) ? `Aucun jour de gel depuis ${a0}` : undefined,
      sources: [...SOURCES, 'Jour de gel : température minimale de 0°C ou moins.', ...note],
      froid: true,
    };
  }
  if (id === 'nuits') {
    const u: [string, string] = ['nuit', 'nuits'];
    const top = plusFortes(lieu.nt);
    return {
      id,
      annees,
      partielle,
      fin,
      panneaux: [{ nom: 'NUITS TROPICALES', court: 'NUITS TROPICALES', precision: 'minimale de 20°C ou plus', unite: u, sens: 'haut', base: 0, valeurs: lieu.nt, couleurs: ['#ffc46b', '#ff5a3c'], degres: false }],
      fiches: top.map((x, k) => ({ annee: x.a, froid: false, lignes: [k ? `${k + 1}e PLACE` : 'RECORD DE NUITS TROPICALES', String(x.a), `${x.v} nuits sans descendre sous 20°C`] })),
      titre: `[NUITS TROPICALES] ${aVilleMaj(ici)}`,
      sousTitre: `Nuits où il fait encore 20°C ou plus, chaque année depuis ${a0}`,
      question: 'Et chez vous, les nuits sont-elles devenues [plus chaudes] ?',
      bilan: bilanJours(lieu.nt, u),
      vide: rien(lieu.nt) ? `Aucune nuit tropicale depuis ${a0}` : undefined,
      sources: [...SOURCES, 'Nuit tropicale : température minimale de 20°C ou plus.', ...note],
      froid: false,
    };
  }
  if (id === 'chaleur') {
    const u: [string, string] = ['jour', 'jours'];
    const top = plusFortes(lieu.c30, lieu.c35);
    return {
      id,
      annees,
      partielle,
      fin,
      panneaux: [{ nom: 'JOURS À 30°C OU PLUS', court: 'JOURS À 30°C', precision: 'maximale de la journée', unite: u, sens: 'haut', base: 0, valeurs: lieu.c30, fort: lieu.c35, nomFort: 'dont 35°C ou plus', couleurs: ['#ffd36b', '#ff7a2f'], couleurFort: '#e0202a', degres: false }],
      fiches: top.map((x, k) => ({ annee: x.a, froid: false, lignes: [k ? `${k + 1}e PLACE` : 'RECORD DE FORTES CHALEURS', String(x.a), `${x.v} jours à 30°C ou plus, dont ${lieu.c35[x.a - a0]} à 35°C ou plus`] })),
      titre: `[FORTES CHALEURS] ${aVilleMaj(ici)}`,
      sousTitre: `Jours où la température atteint 30°C, chaque année depuis ${a0}`,
      question: top[0] ? `Vous souvenez-vous de l’été [${top[0].a}] ?` : 'Et chez vous, il fait plus chaud ?',
      bilan: bilanJours(lieu.c30, u),
      vide: rien(lieu.c30) ? `Aucun jour à 30°C depuis ${a0}` : undefined,
      sources: [...SOURCES, 'Forte chaleur : température maximale de 30°C ou plus.', ...note],
      froid: false,
    };
  }
  if (id === 'canicule') {
    const c = caniculeDe(lieu, ville.dep);
    const jours = c?.jours ?? annees.map(() => 0);
    const [sn, sx] = c?.seuils ?? [0, 0];
    const dep = c ? (c.deps.includes(ville.dep) ? ville.dep : c.deps[0]) : ville.dep;
    const u: [string, string] = ['jour', 'jours'];
    // Fiches : les épisodes les plus longs, puis les plus intenses.
    const episodes = [...(c?.episodes ?? [])].sort((p, q) => q.duree - p.duree || q.ibmx - p.ibmx).slice(0, 3);
    return {
      id,
      annees,
      partielle,
      fin,
      panneaux: [{ nom: 'JOURS DE CANICULE', court: 'JOURS DE CANICULE', precision: `seuils : ${sn}°C la nuit, ${sx}°C le jour, sur 3 jours`, unite: u, sens: 'haut', base: 0, valeurs: jours, couleurs: ['#ff9a4c', '#d8102a'], degres: false }],
      fiches: episodes.map((e) => ({
        annee: dateJour(e.jour).getUTCFullYear(),
        froid: false,
        lignes: ['CANICULE', periode({ froid: false, jour: e.jour, duree: e.duree, extreme: 0, severite: 0 }), `${e.duree} jours, jusqu’à ${deg(e.ibmx)} de maximale (moyenne sur 3 jours)`],
      })),
      titre: `[CANICULES] ${aVilleMaj(ici)}`,
      sousTitre: `Jours de canicule selon les seuils d’alerte du département, depuis ${a0}`,
      question: 'Quelle [canicule] vous a le plus marqué ?',
      bilan: bilanJours(jours, u),
      vide: rien(jours) ? `Aucune canicule depuis ${a0}` : undefined,
      sources: [
        ...SOURCES,
        `Canicule : 3 jours au moins où les moyennes des minimales et des maximales atteignent ${sn}°C et ${sx}°C (seuils d’alerte, ${DEPARTEMENTS_FR[dep] ?? dep}).`,
        ...note,
      ],
      froid: false,
    };
  }
  if (id === 'extremes') {
    const hauts = lieu.tx.map((e) => e?.valeur ?? null);
    const bas = lieu.tn.map((e) => e?.valeur ?? null);
    const vh = hauts.filter((v): v is number => v !== null);
    const vb = bas.filter((v): v is number => v !== null);
    const recordH = annees[hauts.indexOf(Math.max(...vh))];
    const recordB = annees[bas.indexOf(Math.min(...vb))];
    const date = (e: { jour: number } | null, a: number) => (e ? jourMois(a, e.jour) : null);
    const eH = lieu.tx[recordH - a0]!;
    const eB = lieu.tn[recordB - a0]!;
    return {
      id,
      annees,
      partielle,
      fin,
      panneaux: [
        { nom: 'PLUS FORTE CHALEUR', court: 'AU PLUS CHAUD', precision: 'maximale la plus haute de l’année', unite: ['', ''], sens: 'haut', base: Math.floor(Math.min(...vh)) - 1, valeurs: hauts, couleurs: ['#ffd36b', '#e0202a'], dates: lieu.tx.map((e, i) => date(e, annees[i])), degres: true },
        { nom: 'PLUS FORT FROID', court: 'AU PLUS FROID', precision: 'minimale la plus basse de l’année', unite: ['', ''], sens: 'bas', base: Math.ceil(Math.max(...vb)) + 1, valeurs: bas, couleurs: ['#bfe6ff', '#4f5ff0'], dates: lieu.tn.map((e, i) => date(e, annees[i])), degres: true },
      ],
      fiches: [
        { annee: recordB, froid: true, lignes: ['RECORD DE FROID', `${jourMois(recordB, eB.jour)} ${recordB}`, `${deg(eB.valeur)} au plus bas de la nuit`] },
        { annee: recordH, froid: false, lignes: ['RECORD DE CHALEUR', `${jourMois(recordH, eH.jour)} ${recordH}`, `${deg(eH.valeur)} au plus chaud de la journée`] },
      ],
      titre: `[CHALEUR] ET {FROID} EXTRÊMES ${aVilleMaj(ici)}`,
      sousTitre: `La température la plus haute et la plus basse de chaque année depuis ${a0}`,
      question: `Où étiez-vous le [${jourMois(recordH, eH.jour)} ${recordH}] ?`,
      bilan: [`Record de chaleur : ${deg(eH.valeur)} le ${jourMois(recordH, eH.jour)} ${recordH}`, `Record de froid : ${deg(eB.valeur)} le ${jourMois(recordB, eB.jour)} ${recordB}`],
      sources: [...SOURCES, 'Maximale et minimale : plus haute et plus basse des températures horaires de la maille, moyennées sur 8 km.', ...note],
      froid: false,
    };
  }
  // Réchauffement : moyenne de chaque année complète, écart à 1961-1990.
  const moy = lieu.tm.map((v, i) => (partielle && i === n - 1 ? null : v));
  const ref = surPeriode(annees, moy, ...ancien) ?? 0;
  const ecarts = moy.map((v) => (v === null ? null : Math.round((v - ref) * 100) / 100));
  const top = plusFortes(ecarts);
  // Écart affiché : différence des deux moyennes telles qu'elles sont écrites, pour que le calcul tombe juste à la lecture.
  const moyRecente = surPeriode(annees, moy, ...recent) ?? ref;
  const recentE = Math.round((Number(moyRecente.toFixed(1)) - Number(ref.toFixed(1))) * 10) / 10;
  return {
    id,
    annees: partielle ? annees.slice(0, -1) : annees,
    partielle: false,
    fin,
    panneaux: [{ nom: 'TEMPÉRATURE MOYENNE', court: `ÉCART À ${ancien[0]}-${ancien[1]}`, precision: `écart à la moyenne ${ancien[0]}-${ancien[1]} (${deg(ref)})`, unite: ['', ''], sens: 'ecart', base: 0, valeurs: partielle ? ecarts.slice(0, -1) : ecarts, couleurs: ['#2166ac', '#b2182b'], degres: true }],
    fiches: top.map((x, k) => ({ annee: x.a, froid: false, lignes: [k ? `${k + 1}e ANNÉE LA PLUS CHAUDE` : 'ANNÉE LA PLUS CHAUDE', String(x.a), `${ecart(x.v)} par rapport à ${ancien[0]}-${ancien[1]}`] })),
    titre: `[LE RÉCHAUFFEMENT] ${aVilleMaj(ici)}`,
    sousTitre: `Température moyenne de chaque année depuis ${a0}, écart à ${ancien[0]}-${ancien[1]}`,
    question: `${ecart(recentE)} en moyenne depuis ${recent[0]} : [vous le sentez] ?`,
    bilan: [`${ancien[0]}-${ancien[1]} : ${deg(ref)} de moyenne`, `${recent[0]}-${recent[1]} : ${deg(moyRecente)} de moyenne, ${ecart(recentE)}`],
    sources: [...SOURCES, 'Moyenne des températures de la journée, sur l’année.'],
    froid: false,
  };
}

/** « À LYON », « AU MANS », « AUX ANGLES ». */
export function aVilleMaj(nom: string) {
  const a = /^Le /.test(nom) ? `au ${nom.slice(3)}` : /^Les /.test(nom) ? `aux ${nom.slice(4)}` : `à ${nom}`;
  return a.toUpperCase();
}

/** Formats d'une valeur : « 58 », « 40,7°C », « +1,2°C ». */
export function texteValeur(p: Panneau, v: number): string {
  if (!p.degres) return p.decimales ? nombre(v, p.decimales) : String(Math.round(v));
  return p.sens === 'ecart' ? ecart(v) : deg(v);
}
