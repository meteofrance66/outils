import { DEPARTEMENTS_FR } from './departements-fr';
import { nomPropre } from './noms-stations';
import type { JourneeTemperature, ModeTemperature, ReleveTemperature } from './obs-temperature';

/** Espace insécable, et espace fine insécable (avant « ; », « ? » et « ! »). */
export const NBSP = '\u00a0';
export const NNBSP = '\u202f';

/** Valeur à la française, avec le vrai signe moins. */
export const nombre = (v: number) => (Math.abs(v) < 0.05 ? '0,0' : v.toFixed(1).replace('.', ',').replace('-', '−'));
/** « Les Arcs » → « aux Arcs », « Le Luc » → « au Luc », sinon « à … ». */
export const aLieu = (nom: string) => (/^les /i.test(nom) ? `aux ${nom.slice(4)}` : /^le /i.test(nom) ? `au ${nom.slice(3)}` : /^(mont|pic|col|cap) |^cap-/i.test(nom) ? `au ${nom}` : /^pointe /i.test(nom) ? `à la ${nom}` : /^aiguille /i.test(nom) ? `à l’${nom}` : `à ${nom}`);

const partiesParis = (iso: string) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: 'numeric', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return { h: Number(p.hour), m: Number(p.minute) };
};
/** « 15h42 » (heure de Paris), sans espace. */
export const heureParis = (iso: string) => {
  const { h, m } = partiesParis(iso);
  return `${h}h${String(m).padStart(2, '0')}`;
};
export const heureDe = (iso: string) => partiesParis(iso).h;

/**
 * Typographie française : apostrophes courbes, « °C » collé au nombre (« 18,7°C »), espaces insécables avant « : », « ; », « ? », « ! » et dans les heures (« 15 h 42 »),
 * vrai signe moins devant un nombre négatif, espaces multiples réduites. Les crochets (passage surligné du titre) sont conservés.
 */
export function typographieFr(texte: string): string {
  return texte
    .replace(/[ \t\u00a0]*\n[ \t\u00a0]*/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/'/g, '’')
    .replace(/(\d)[ \u00a0\u202f]*°[ \u00a0\u202f]*C\b/g, `$1°C`)
    .replace(/(^|[\s(\[])-(?=\d)/g, '$1−')
    .replace(/(\d)[ \u00a0\u202f]*h[ \u00a0\u202f]*(\d{2})\b/g, '$1h$2')
    .replace(/(\d)[ \u00a0\u202f]+h\b/g, '$1h')
    .replace(/[ \u00a0]*:(?=\s|$)/g, `${NBSP}:`)
    .replace(/[ \u00a0\u202f]*([;?!])/g, `${NNBSP}$1`)
    .trim();
}

/** Nombre de mots d'un titre (les crochets et les unités « °C » ne comptent pas). */
export function compterMots(texte: string): number {
  return texte
    .replace(/[[\]]/g, '')
    .split(/[\s\u00a0\u202f]+/)
    .filter((m) => /[\p{L}\d]/u.test(m) && !m.startsWith('°')).length;
}

/** Un titre en plusieurs lignes (en-tête, puis les extrêmes) se lit ligne par ligne : 12 mots au plus par ligne. Sinon, 5 à 12 mots. */
export function longueurTitreCorrecte(titre: string): boolean {
  const lignes = titre.split('\n').filter((l) => l.trim());
  if (lignes.length > 1) return lignes.length <= 3 && lignes.every((l) => compterMots(l) <= 12);
  const mots = compterMots(titre);
  return mots >= 5 && mots <= 12;
}

export type StyleTitre = 'observees' | 'presse' | 'reseaux' | 'institutionnel';
export const STYLES_TITRE: { id: StyleTitre; libelle: string }[] = [
  { id: 'observees', libelle: 'Observé (extrêmes et lieux)' },
  { id: 'presse', libelle: 'Presse (journalistique)' },
  { id: 'reseaux', libelle: 'Réseaux sociaux (dynamique)' },
  { id: 'institutionnel', libelle: 'Institutionnel (factuel)' },
];

export interface Proposition {
  titre: string;
  sous: string;
}
export interface Propositions {
  observees: Proposition;
  presse: Proposition;
  reseaux: Proposition;
  institutionnel: Proposition;
  /** Formulation retenue automatiquement, et pourquoi. */
  choix: StyleTitre;
  raison: string;
}

export interface EntreeTitres {
  mode: ModeTemperature;
  jour: 0 | -1;
  stations: ReleveTemperature[];
  altMax: number;
  /** Journée terminée (maximale ou minimale définitive). */
  complete: boolean;
  /** Dernier relevé pris en compte. */
  jusqua: string;
  /** Début de la période (ISO) et journée des extrêmes : 0 h à 24 h (par défaut) ou 6 h UTC à 6 h UTC (maximales). */
  debut?: string;
  journee?: JourneeTemperature;
  /** Où : « en France » (par défaut), « dans le Grand Est », « sur le Gard »… */
  lieu?: string;
  /** Carte d'un seul département : inutile de répéter son nom après chaque station. */
  sansDepartement?: boolean;
}

/** Faits tirés des relevés, communs aux titres, au contrôle de cohérence et aux tests. */
export interface FaitsTemperature {
  base: ReleveTemperature[];
  froid: ReleveTemperature;
  chaud: ReleveTemperature;
  ecart: number;
  /** Stations strictement sous 0°C, et à 0°C ou moins. */
  sousZero: ReleveTemperature[];
  zeroOuMoins: ReleveTemperature[];
}

export function faitsTemperature(stations: ReleveTemperature[], altMax: number): FaitsTemperature | null {
  const base = stations.filter((s) => (s.alt ?? 0) <= altMax).sort((a, b) => a.v - b.v);
  if (base.length < 5) return null;
  const froid = base[0];
  const chaud = base[base.length - 1];
  return { base, froid, chaud, ecart: chaud.v - froid.v, sousZero: base.filter((s) => s.v < 0), zeroOuMoins: base.filter((s) => s.v <= 0) };
}

/** « Chichilianne (Isère) » : la commune de la station et son département. */
const lieuDepAvec = (r: ReleveTemperature, avecDep: boolean) => {
  const dep = DEPARTEMENTS_FR[r.dep];
  return dep && avecDep ? `${nomPropre(r.nom)} (${dep})` : nomPropre(r.nom);
};
const t = (v: number) => `${nombre(v)}°C`;

/** Trois formulations du titre et du sous-titre, et celle qui convient le mieux aux relevés. Les crochets entourent le passage surligné. */
export function propositionsTitres(e: EntreeTitres): Propositions | null {
  const f = faitsTemperature(e.stations, e.altMax);
  if (!f) return null;
  const lieu = e.lieu ?? 'en France';
  const lieuDep = (r: ReleveTemperature) => lieuDepAvec(r, !e.sansDepartement);
  const aLieuDep = (r: ReleveTemperature) => aLieu(lieuDep(r));
  const { froid, chaud, ecart, sousZero, zeroOuMoins } = f;
  const enCours = e.jour === 0 && !e.complete;
  const heure = heureParis(e.jusqua);
  const quand = e.jour === -1 ? 'hier' : 'aujourd’hui';
  const quandMini = e.jour === -1 ? 'hier' : 'depuis minuit';
  // Journée de 6 h UTC à 6 h UTC : heures de Paris réelles (7 h en hiver, 8 h en été).
  const six = e.journee === '6-6' && !!e.debut;
  const heureDebut = six ? heureParis(e.debut!) : '0h00';
  const periode = enCours ? `de ${heureDebut} à ${heure}` : six ? `sur 24 h, de ${heureDebut} à ${heureDebut}` : 'sur la journée';
  const ecartEntier = Math.floor(ecart);

  let presse: Proposition;
  let reseaux: Proposition;
  let institutionnel: Proposition;

  if (e.mode === 'direct') {
    presse = {
      titre: `Plus de [${ecartEntier}°C] d’écart entre ${nomPropre(froid.nom)} et ${nomPropre(chaud.nom)}`,
      sous: `${t(froid.v)} ${aLieuDep(froid)} et ${t(chaud.v)} ${aLieuDep(chaud)}, relevés de ${heure}`,
    };
    reseaux = {
      titre: `Plus de [${ecartEntier}°C] d’écart ${lieu}`,
      sous: `Le plus froid : ${t(froid.v)} ${aLieuDep(froid)} · le plus doux : ${t(chaud.v)} ${aLieuDep(chaud)}`,
    };
    institutionnel = {
      titre: `Températures observées ${lieu} à [${heure}]`,
      sous: `Extrêmes : ${t(froid.v)} ${aLieuDep(froid)}, ${t(chaud.v)} ${aLieuDep(chaud)}`,
    };
  } else if (e.mode === 'maxi') {
    const n = sousZero.length;
    const basses = sousZero.slice(0, 2);
    presse =
      n >= 3
        ? {
            titre: `${n} stations ${enCours ? 'toujours sous' : 'restées sous'} [0°C] ${quand}`,
            sous: `Maximales les plus basses : ${basses.map((s) => `${t(s.v)} ${aLieuDep(s)}`).join(' et ')}`,
          }
        : {
            titre: `Jusqu’à [${t(chaud.v)}] ${aLieu(nomPropre(chaud.nom))} ${quand}`,
            sous: `${lieuDep(chaud)} en tête des maximales · la plus basse : ${t(froid.v)} ${aLieuDep(froid)}`,
          };
    reseaux =
      n >= 3
        ? { titre: `Gel persistant : [${n} stations] sous 0°C ${quand}`, sous: `Maximales ${periode} · la plus élevée : ${t(chaud.v)} ${aLieuDep(chaud)}` }
        : { titre: `${nomPropre(chaud.nom)} en tête avec [${t(chaud.v)}] ${quand}`, sous: `Maximales ${periode} · la plus basse : ${t(froid.v)} ${aLieuDep(froid)}` };
    institutionnel = {
      titre: `Températures maximales observées [${quand}]`,
      sous: n >= 3 ? `${n} stations restent sous 0°C ; maximale la plus élevée : ${t(chaud.v)} ${aLieuDep(chaud)}` : `De ${t(froid.v)} ${aLieuDep(froid)} à ${t(chaud.v)} ${aLieuDep(chaud)}, ${periode}`,
    };
  } else {
    const n = zeroOuMoins.length;
    presse = {
      titre: `Jusqu’à [${t(froid.v)}] ${aLieu(nomPropre(froid.nom))} ${quandMini}`,
      sous: `${n > 0 ? `${n} station${n > 1 ? 's' : ''} à 0°C ou moins` : 'Aucune station à 0°C ou moins'} · minimale la plus douce : ${t(chaud.v)} ${aLieuDep(chaud)}`,
    };
    reseaux =
      n > 0
        ? { titre: `Gel sur [${n} station${n > 1 ? 's' : ''}] ${quandMini}`, sous: `Minimale la plus basse : ${t(froid.v)} ${aLieuDep(froid)} · la plus douce : ${t(chaud.v)} ${aLieuDep(chaud)}` }
        : { titre: `Aucun gel : [${t(froid.v)}] au plus bas ${quandMini}`, sous: `Minimale la plus basse ${aLieuDep(froid)} · la plus douce : ${t(chaud.v)} ${aLieuDep(chaud)}` };
    institutionnel = {
      titre: `Températures minimales observées [${quand}]`,
      sous: `De ${t(froid.v)} ${aLieuDep(froid)} à ${t(chaud.v)} ${aLieuDep(chaud)}${enCours ? `, ${periode}` : ''}`,
    };
  }

  // Un titre de plus de 12 mots (noms de stations longs) est raccourci : sans les noms de lieux.
  if (compterMots(presse.titre) > 12) {
    presse = { ...presse, titre: presse.titre.replace(/ entre .+$/, ` ${lieu}`) };
  }
  // Titre par défaut : ce qui est observé (et où, hors France entière), puis les deux extrêmes avec leurs lieux.
  const sujet = e.mode === 'maxi' ? 'Températures maximales observées' : e.mode === 'mini' ? 'Températures minimales observées' : 'Températures observées';
  const observees: Proposition = {
    titre: [
      lieu === 'en France' ? sujet : `${sujet} ${lieu}`,
      `Le plus ${froid.v < 10 ? 'froid' : 'frais'} : [${t(froid.v)}] ${aLieuDep(froid)}`,
      `Le plus ${chaud.v >= 25 ? 'chaud' : 'doux'} : [${t(chaud.v)}] ${aLieuDep(chaud)}`,
    ].join('\n'),
    sous: '',
  };
  return { observees, presse, reseaux, institutionnel, choix: 'observees', raison: 'la grandeur observée, puis les extrêmes et leurs lieux' };
}
