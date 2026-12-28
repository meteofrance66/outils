/**
 * « Le 66 en chiffres » : extrêmes, classements et textes des stations Météo-France des Pyrénées-Orientales. Calculs et phrases, sans réseau ni
 * canevas. Chaque grandeur a sa propre définition : maximale, minimale, amplitude (même station, même journée), variation (même station, même
 * heure la veille), écart entre stations, contraste au même instant.
 */
export type Jour66 = 'hier' | 'aujourdhui';
export interface Station66 {
  id: string; nom: string; ca: string; secteur: string; alt: number | null;
  /** Maximale et minimale depuis minuit (°C), et leur heure (ISO, fin de l'heure de l'extrême). */
  tx: number | null; txH: string | null; tn: number | null; tnH: string | null;
  /** Rafale maximale (km/h) et son heure ; pluie (mm). Nul : pas mesuré, jamais zéro. */
  raf: number | null; rafH: string | null; rr: number | null;
  /** Température à la même heure moins 24 h (°C). */
  var24: number | null;
  /** Température du dernier relevé (journée en cours seulement). */
  t: number | null;
}
export interface Contraste { v: number; h: string; chaud: string; tChaud: number; froid: string; tFroid: number; stations: number }
export interface Journee66 {
  jour: string; quand: Jour66; jusqua: string; complete: boolean; stations: Station66[]; contraste: Contraste | null;
  /** Direction dominante du vent aux heures les plus ventées (degrés), nulle si trop peu de mesures. */
  direction: number | null; heureVar: string | null;
  /** Rafales du fichier officiel de Météo-France (sinon : relevés en direct, un peu plus faibles). */
  officielles?: boolean;
}

/** Noms des stations, en français et en catalan, et leur secteur. */
const LIEUX: Record<string, [nom: string, ca: string, secteur: string]> = {
  EUS: ['Eus', 'Eus', 'Conflent'], CERET: ['Céret', 'Ceret', 'Vallespir'], SERRALONGUE: ['Serralongue', 'Serrallonga', 'Haut-Vallespir'], VINCA: ['Vinça', 'Vinçà', 'Conflent'],
  TAURINYA: ['Taurinya', 'Taurinyà', 'Conflent'], 'ILLE-SUR-TET': ['Ille-sur-Têt', 'Illa', 'Plaine du Roussillon'], VIVES: ['Vivès', 'Vivers', 'Vallespir'], CAIXAS: ['Caixas', 'Queixàs', 'Aspres'],
  'CANET-EN-ROUSSILLON': ['Canet-en-Roussillon', 'Canet de Rosselló', 'Plaine du Roussillon'], TORREILLES: ['Torreilles', 'Torrelles de la Salanca', 'Salanque'], 'LE BOULOU': ['Le Boulou', 'El Voló', 'Vallespir'],
  PERPIGNAN: ['Perpignan', 'Perpinyà', 'Perpignan et agglomération'], 'ST MARSAL': ['Saint-Marsal', 'Sant Marçal', 'Aspres'], 'LE TECH LA LLAU_SAPC': ['Le Tech', 'El Tec', 'Haut-Vallespir'],
  MOSSET: ['Mosset', 'Mosset', 'Conflent'], 'CAP BEAR': ['Cap Béar', 'Cap Bear', 'Côte Vermeille'], 'ST PAUL DE FENOUILLET': ['Saint-Paul-de-Fenouillet', 'Sant Pau de Fenollet', 'Fenouillèdes'],
  RAILLEU: ['Railleu', 'Ralleu', 'Haut-Conflent'], TARGASONNE: ['Targasonne', 'Targasona', 'Cerdagne'], FORMIGUERES: ['Formiguères', 'Formiguera', 'Capcir'],
  'LE PERTHUS': ['Le Perthus', 'El Pertús', 'Albères'],
  'CANIGOU-NIVOSE': ['Canigou', 'Canigó', 'Haute montagne'], 'PUIGMAL-NIVOSE': ['Puigmal', 'Puigmal', 'Haute montagne'],
};
export const lieu66 = (brut: string): { nom: string; ca: string; secteur: string } => {
  const l = LIEUX[brut.trim().toUpperCase()];
  if (l) return { nom: l[0], ca: l[1], secteur: l[2] };
  const nom = brut.replace(/[_ -](nivose|sapc|edf)$/i, '').toLowerCase().replace(/(^|[\s'-])\p{L}/gu, (x) => x.toUpperCase());
  return { nom, ca: nom, secteur: '' };
};

export type Mesure66 = 'tx' | 'tn' | 'raf' | 'rr' | 'chauffe' | 'refroidit' | 'amplitude';
const LIRE: Record<Mesure66, (s: Station66) => number | null> = {
  tx: (s) => s.tx, tn: (s) => s.tn, raf: (s) => s.raf, rr: (s) => (s.rr != null && s.rr > 0 ? s.rr : null),
  chauffe: (s) => (s.var24 != null && s.var24 > 0 ? s.var24 : null), refroidit: (s) => (s.var24 != null && s.var24 < 0 ? s.var24 : null),
  amplitude: (s) => (s.tx != null && s.tn != null ? Math.round((s.tx - s.tn) * 10) / 10 : null),
};
export interface Rang66 { s: Station66; v: number; rang: number; /** Nom du groupe (secteur, tranche d'altitude) dont c'est la meilleure station. */ groupe?: string }
/** Classement d'une mesure ; les ex æquo ont le même rang, une mesure absente ne compte jamais pour zéro. */
export function classement(stations: Station66[], mesure: Mesure66): Rang66[] {
  const sens = mesure === 'tn' || mesure === 'refroidit' ? 1 : -1;
  const l = stations.flatMap((s) => { const v = LIRE[mesure](s); return v == null ? [] : [{ s, v, rang: 0 }]; }).sort((a, b) => sens * (a.v - b.v) || a.s.nom.localeCompare(b.s.nom, 'fr'));
  l.forEach((x, i) => { x.rang = i && l[i - 1].v === x.v ? l[i - 1].rang : i + 1; });
  return l;
}
/** Classement des groupes (secteurs, tranches d'altitude) : chacun est représenté par sa meilleure station. */
export function classementGroupes(stations: Station66[], mesure: Mesure66, groupe: (s: Station66) => string): Rang66[] {
  const vus = new Set<string>();
  const l = classement(stations, mesure).flatMap((x) => { const g = groupe(x.s); if (!g || vus.has(g)) return []; vus.add(g); return [{ ...x, groupe: g }]; });
  l.forEach((x, i) => { x.rang = i && l[i - 1].v === x.v ? l[i - 1].rang : i + 1; });
  return l;
}
/** Les N premiers rangs, sans couper un groupe d'ex æquo en tête ; jamais plus de N lignes affichées. */
export const podium = (stations: Station66[], mesure: Mesure66, n: number) => classement(stations, mesure).slice(0, n);

const nombre = (v: number, d = 1) => (Object.is(v, -0) ? 0 : v).toLocaleString('fr-FR', { maximumFractionDigits: d }).replace('-', '−');
export const degres = (v: number, signe = false) => `${signe && v > 0 ? '+' : ''}${nombre(v)}°C`;
export const ecrire66 = (mesure: Mesure66, v: number) => (mesure === 'raf' ? `${Math.round(v)} km/h` : mesure === 'rr' ? `${nombre(v)} mm` : degres(v, mesure === 'chauffe' || mesure === 'refroidit'));
export const heure66 = (iso: string | null) => {
  if (!iso) return '';
  const [h, m] = new Date(iso).toLocaleTimeString('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' }).split(':');
  return m === '00' ? `${Number(h)} h` : `${Number(h)} h ${m}`;
};
const date = (jour: string, langue: string) => new Date(`${jour}T12:00:00Z`).toLocaleDateString(langue, { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' }).replace(/ 1 /, langue === 'fr-FR' ? ' 1er ' : ' 1 ');
export const jour66 = (jour: string) => date(jour, 'fr-FR');
const MOIS_CA = ['de gener', 'de febrer', 'de març', 'd’abril', 'de maig', 'de juny', 'de juliol', 'd’agost', 'de setembre', 'd’octubre', 'de novembre', 'de desembre'];
const JOURS_CA = ['diumenge', 'dilluns', 'dimarts', 'dimecres', 'dijous', 'divendres', 'dissabte'];
export const jourCa = (jour: string) => { const d = new Date(`${jour}T12:00:00Z`); return `${JOURS_CA[d.getUTCDay()]} ${d.getUTCDate()} ${MOIS_CA[d.getUTCMonth()]}`; };
const fete = (jour: string) => (jour.endsWith('-12-25') ? ' à Noël' : jour.endsWith('-01-01') ? ' au Jour de l’an' : '');
const feteCa = (jour: string) => (jour.endsWith('-12-25') ? ' per Nadal' : jour.endsWith('-01-01') ? ' per Cap d’Any' : '');
const maj = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Vent de nord-ouest : la tramontane ; de sud-est : la marinade ; sinon, ou sans direction connue, « le vent ». */
export type Vent66 = 'tramontane' | 'marinade' | 'vent';
export const vent66 = (dir: number | null): Vent66 => (dir == null ? 'vent' : dir >= 270 || dir <= 20 ? 'tramontane' : dir >= 80 && dir <= 190 ? 'marinade' : 'vent');
const SUJET_VENT: Record<Vent66, [string, string]> = { tramontane: ['La tramontane', 'La tramuntana'], marinade: ['La marinade', 'La marinada'], vent: ['Le vent', 'El vent'] };

export type IdSujet66 = 'quiz' | 'tramontane' | 'duel' | 'championnat' | 'records' | 'bilan' | 'extremes' | 'ecart' | 'reveil' | 'chaud' | 'froid' | 'vent' | 'pluie' | 'chauffe' | 'refroidit' | 'amplitude';
/** Sujets qui portent sur une période, ou sur deux stations : calculés dans le66-suite.ts. */
export const SUITE_66: { id: IdSujet66; nom: string }[] = [
  { id: 'tramontane', nom: '🌬️ Tramontane en détail' }, { id: 'duel', nom: '⚔️ Duel catalan' }, { id: 'championnat', nom: '🥇 Championnat' }, { id: 'records', nom: '📊 Records' }, { id: 'bilan', nom: '🗓️ Bilans' }, { id: 'quiz', nom: '🎯 Quiz du mois' },
];
export const SUJETS_66: { id: IdSujet66; nom: string; mesure?: Mesure66 }[] = [
  { id: 'extremes', nom: '🏆 Les extrêmes du 66' }, { id: 'vent', nom: '💨 Tramontane', mesure: 'raf' }, { id: 'chaud', nom: '☀️ Les plus chaudes', mesure: 'tx' }, { id: 'froid', nom: '❄️ Les plus froides', mesure: 'tn' },
  { id: 'ecart', nom: '↕️ Le grand écart' }, { id: 'reveil', nom: '🌅 Le réveil du 66' }, { id: 'pluie', nom: '🌧️ Pluie', mesure: 'rr' },
  { id: 'chauffe', nom: '📈 Réchauffement', mesure: 'chauffe' }, { id: 'refroidit', nom: '📉 Refroidissement', mesure: 'refroidit' }, { id: 'amplitude', nom: '🎢 Amplitude', mesure: 'amplitude' },
];
export type TypeEcart = 'maxi' | 'mini' | 'instant';
export interface CoteDuel { nom: string; valeur: string; info: string; /** Meilleure valeur de la commune, sous son score. */ bas?: string }
export interface Fiche66 {
  sujet: IdSujet66; mesure?: Mesure66;
  titre: string; sous: string; pastille: string;
  /** Commune en vedette : c'est d'elle qu'on affiche la photo. */
  vedette: Station66 | null;
  liste: Rang66[];
  ecart?: { v: number; chaud: string; tChaud: number; froid: string; tFroid: number; quand: string };
  cases?: { titre: string; lieu: string; valeur: string; detail: string; ton: 'chaud' | 'froid' | 'vent' | 'pluie' }[];
  /** Quiz : questions à trois choix ; `revele` montre la bonne réponse. */
  quiz?: { questions: { q: string; choix: [string, string, string]; bonne: 0 | 1 | 2; detail: string }[]; revele: boolean };
  /** Commune en vedette, quand ce n'est pas la valeur du jour de la station. */
  heros?: { nom: string; valeur: string; droite: string[] };
  /** Classement déjà écrit ; `ton` donne la couleur, `part` la longueur de la barre (0 à 1). */
  lignes?: { rang?: number; nom: string; info: string; valeur: string; part?: number; marque?: string; ton: Mesure66 }[];
  /** Phrases à la place du classement quand il n'y a qu'une valeur. */
  seule?: string[];
  courbe?: { points: { t: number; v: number | null }[]; seuils: number[] };
  compteurs?: { nom: string; valeur: string }[];
  duel?: { a: CoteDuel; b: CoteDuel; gagnant: 'a' | 'b' | '=' | ''; mot: string; lignes: { nom: string; a: string; b: string; gagnant: 'a' | 'b' | '=' | '' }[]; /** Matin : quand vient la réponse, et le score jour par jour. */ reponse?: string; bande?: { jours: ('a' | 'b' | '=' | '')[]; legende: string } };
  froides?: Rang66[]; douces?: Rang66[]; gelees?: number; mesurees?: number;
  texte: string; texteCa: string; provisoire: boolean; vent: Vent66;
}

const detail = (s: Station66, mesure: Mesure66) => [s.alt != null ? `${s.alt.toLocaleString('fr-FR')} m` : '', mesure === 'tx' ? heure66(s.txH) && `vers ${heure66(s.txH)}` : mesure === 'tn' ? heure66(s.tnH) && `vers ${heure66(s.tnH)}` : mesure === 'raf' ? heure66(s.rafH) && `vers ${heure66(s.rafH)}` : ''].filter(Boolean).join(' · ');
export const detail66 = detail;
const ensemble = (l: string[], et: string) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} ${et} ${l[l.length - 1]}`);

export const ensemble66 = ensemble;

/** Titre et accroches : la commune d'abord, le chiffre ensuite. Le verbe suit la mesure, sans exagérer. */
function accroche(d: Journee66, mesure: Mesure66, l: Rang66[], vent: Vent66): { fr: string; ca: string } {
  const tete = l.filter((x) => x.rang === 1);
  const [un] = l;
  const v = ecrire66(mesure, un.v);
  const suivant = l.find((x) => x.rang > 1);
  const marge = suivant ? Math.abs(un.v - suivant.v) : 0;
  // Une montagne prend l'article dans une phrase : « le Canigou grelotte ».
  const sommet = (nom: string) => /^(Canig|Puigmal)/.test(nom);
  const fr = ensemble(tete.slice(0, 3).map((x) => (sommet(x.s.nom) ? `Le ${x.s.nom}` : x.s.nom)), 'et').replace(/(, | et )Le (?=Canig|Puigmal)/g, '$1le ');
  const ca = ensemble(tete.slice(0, 3).map((x) => (sommet(x.s.ca) ? `El ${x.s.ca}` : x.s.ca)), 'i').replace(/(, | i )El (?=Canig|Puigmal)/g, '$1el ');
  const n = tete.length > 1;
  const [F, C] = [fete(d.jour), feteCa(d.jour)];
  if (mesure === 'tx') return n ? { fr: `${fr} à égalité : ${v}${F} !`, ca: `${ca}, empat: ${v}${C}!` } : marge >= 1 ? { fr: `${fr} écrase tout le monde : ${v}${F} !`, ca: `${ca} guanya de llarg: ${v}${C}!` } : { fr: `${fr} en tête d’un souffle : ${v}${F} !`, ca: `${ca} guanya per poc: ${v}${C}!` };
  if (mesure === 'tn') return un.v < 0 ? { fr: `${fr} ${n ? 'grelottent' : 'grelotte'} : ${v}${F} !`, ca: `${ca} ${n ? 'tremolen' : 'tremola'} de fred: ${v}${C}!` } : { fr: `${fr}, ${n ? 'les coins les plus frais' : 'le coin le plus frais'} du 66 : ${v}`, ca: `${ca}, ${n ? 'els racons més frescos' : 'el racó més fresc'}: ${v}` };
  if (mesure === 'raf') {
    const [q, qc] = SUJET_VENT[vent];
    const [m, mc] = un.v >= 120 ? ['se déchaîne', 'es desferma'] : un.v >= 90 ? ['cogne fort', 'pica fort'] : un.v >= 60 ? ['souffle fort', 'bufa fort'] : ['reste sage', 'es porta bé'];
    return { fr: `${q} ${m} à ${fr} : ${v}`.replace(/à Le /, 'au ').replace(/à Cap /, 'au cap '), ca: `${qc} ${mc} a ${ca}: ${v}`.replace(/ a El /, ' al ').replace(/ a Cap/, ' al Cap') };
  }
  if (mesure === 'rr') return { fr: `${fr} ${n ? 'reçoivent' : 'reçoit'} le plus de pluie : ${v}`, ca: `${ca}, on més ha plogut: ${v}` };
  if (mesure === 'chauffe') return { fr: `${fr} ${n ? 'se réchauffent' : 'se réchauffe'} : ${v} en 24 heures !`, ca: `${ca} s’escalfa: ${v} en 24 hores!` };
  if (mesure === 'refroidit') return { fr: `Coup de froid à ${fr} : ${v} en 24 heures`.replace(/à Le /, 'au ').replace(/à Cap /, 'au cap '), ca: `Cop de fred a ${ca}: ${v} en 24 hores`.replace(/ a El /, ' al ').replace(/ a Cap/, ' al Cap') };
  return { fr: `${fr} ${n ? 'font' : 'fait'} le grand huit : ${nombre(un.v)}°C d’amplitude`, ca: `${ca}, de fred a calor: ${nombre(un.v)}°C de diferència` };
}
const SOUS: Record<Mesure66, string> = { tx: 'Températures maximales', tn: 'Températures minimales', raf: 'Rafales maximales', rr: 'Pluie tombée', chauffe: 'Température comparée à la veille, même heure', refroidit: 'Température comparée à la veille, même heure', amplitude: 'Écart entre la minimale et la maximale du jour' };
const QUESTION: Record<string, [string, string]> = {
  tx: ['Et chez vous, il a fait combien ? 👇', 'I a casa vostra, quina temperatura feia? 👇'], tn: ['Il a fait combien au réveil chez vous ? 👇', 'Quina temperatura feia a casa vostra al matí? 👇'],
  raf: ['Ça souffle comment chez vous ? 👇', 'Com bufa a casa vostra? 👇'], rr: ['Combien dans votre pluviomètre ? 👇', 'Quanta pluja ha caigut a casa vostra? 👇'],
  autre: ['Vous l’avez senti chez vous ? Racontez ! 👇', 'Ho heu notat a casa vostra? Expliqueu-nos-ho! 👇'],
};
const EMOJI: Record<string, string> = { tx: '☀️', tn: '❄️', raf: '💨', rr: '🌧️', chauffe: '📈', refroidit: '📉', amplitude: '🎢' };
const composer = (lignes: (string | false | null | undefined)[]) => lignes.filter((x) => x !== false && x != null).join('\n').replace(/\n{3,}/g, '\n\n').trim();

export interface Options66 {
  n: number; ecart: TypeEcart;
  /** Secteur ou tranche d'altitude à quoi se limitent les stations reçues. */
  zone?: string;
  /** Classer des groupes de stations plutôt que les stations. */
  groupes?: { nom: string; de: (s: Station66) => string };
}
/** Fiche d'un sujet : titre, valeurs et textes ; nulle si aucune mesure ne permet de la faire. */
export function fiche66(d: Journee66, sujet: IdSujet66, o: Options66): Fiche66 | null {
  const S = d.stations;
  const vent = vent66(d.direction);
  const provisoire = !d.complete;
  const quand = d.complete ? maj(jour66(d.jour)) : `${maj(jour66(d.jour))}, relevé de ${heure66(d.jusqua)}`;
  const tags = `#MétéoPaysCatalan #PyrénéesOrientales ${sujet === 'vent' && vent === 'tramontane' ? '#Tramontane' : '#Le66'}`;
  const base = { sujet, pastille: provisoire ? 'PROVISOIRE' : 'LE 66 EN CHIFFRES', provisoire, vent, vedette: null as Station66 | null, liste: [] as Rang66[] };
  const note = provisoire ? 'Relevés provisoires : la journée n’est pas finie.' : null;
  const noteCa = provisoire ? 'Dades provisionals: el dia encara no s’ha acabat.' : null;
  const def = SUJETS_66.find((x) => x.id === sujet)!;
  if (def.mesure) {
    const mesure = def.mesure;
    const tous = classement(S, mesure);
    if (!tous.length) {
      if (mesure !== 'rr' || !S.some((s) => s.rr != null)) return null;
      const n = S.filter((s) => s.rr != null).length;
      return { ...base, mesure, mesurees: n, titre: o.zone ? `${o.zone} : pas une goutte !` : 'Pas une goutte dans le 66 !', sous: `${quand} · ${n} stations, toutes à sec`, texte: composer([o.zone ? `☀️ ${o.zone} : pas une goutte !` : '☀️ Pas une goutte dans le 66 !', `📅 ${maj(jour66(d.jour))}`, '', n > 1 ? `Les ${n} stations de Météo-France ${o.zone ? 'de ce secteur' : 'du département'} sont restées à sec.` : 'La station de Météo-France est restée à sec.', note, '', 'Chez vous aussi, tout est resté sec ? 👇', '', tags]), texteCa: composer([o.zone ? `☀️ ${o.zone}: ni una gota!` : '☀️ Ni una gota al 66!', `📅 ${maj(jourCa(d.jour))}`, '', n > 1 ? `Cap de les ${n} estacions ${o.zone ? 'del sector' : 'del departament'} no ha recollit pluja.` : 'L’estació no ha recollit pluja.', noteCa, '', 'A casa vostra tampoc no ha plogut? 👇', '', tags]) };
    }
    const liste = (o.groupes ? classementGroupes(S, mesure, o.groupes.de) : tous).slice(0, o.n);
    const nomDe = (x: Rang66, ca = false) => (x.groupe ? `${x.groupe} (${ca ? x.s.ca : x.s.nom})` : ca ? x.s.ca : x.s.nom);
    const brut = accroche(d, mesure, tous, vent);
    // « du 66 » ne vaut que pour tout le département.
    const a = o.zone ? { fr: brut.fr.replace(' du 66 :', ` (${o.zone}) :`), ca: brut.ca } : brut;
    const q = QUESTION[mesure] ?? QUESTION.autre;
    const suite = liste.slice(1, 4);
    return {
      ...base, mesure, titre: a.fr, sous: `${SOUS[mesure]}${o.groupes ? `, ${o.groupes.nom}` : ''}${o.zone ? ` · ${o.zone}` : ''} · ${quand}`, vedette: liste[0].s, liste, mesurees: S.filter((s) => (mesure === 'rr' ? s.rr != null : LIRE[mesure](s) != null)).length,
      texte: composer([`${EMOJI[mesure]} ${a.fr}`, `📅 ${maj(jour66(d.jour))}`, '', suite.length > 0 && `Derrière :`, ...suite.map((x) => `${x.rang}. ${nomDe(x)} : ${ecrire66(mesure, x.v)}`), '', note, '', q[0], '', tags]),
      texteCa: composer([`${EMOJI[mesure]} ${a.ca}`, `📅 ${maj(jourCa(d.jour))}`, '', suite.length > 0 && 'Al darrere:', ...suite.map((x) => `${x.rang}. ${nomDe(x, true)}: ${ecrire66(mesure, x.v)}`), '', noteCa, '', q[1], '', tags]),
    };
  }
  const [tx, tn, raf, rr] = (['tx', 'tn', 'raf', 'rr'] as Mesure66[]).map((m) => classement(S, m));
  if (sujet === 'extremes') {
    if (!tx.length || !tn.length) return null;
    const ligne = (l: Rang66[], m: Mesure66) => { const t = l.filter((x) => x.rang === 1); return { lieu: t.length > 2 ? `${t[0].s.nom} et ${t.length - 1} autres` : ensemble(t.map((x) => x.s.nom), 'et'), ca: t.length > 2 ? `${t[0].s.ca} i ${t.length - 1} més` : ensemble(t.map((x) => x.s.ca), 'i'), valeur: ecrire66(m, l[0].v), detail: detail(l[0].s, m) }; };
    const cases: (NonNullable<Fiche66['cases']>[number] & { ca: string })[] = [{ titre: 'Le plus chaud', ton: 'chaud', ...ligne(tx, 'tx') }, { titre: 'Le plus froid', ton: 'froid', ...ligne(tn, 'tn') }];
    if (raf.length) cases.push({ titre: 'La plus forte rafale', ton: 'vent', ...ligne(raf, 'raf') });
    if (rr.length) cases.push({ titre: 'Le plus de pluie', ton: 'pluie', ...ligne(rr, 'rr') });
    else if (S.some((s) => s.rr != null)) cases.push({ titre: 'La pluie', ton: 'pluie', lieu: 'Tout le 66 à sec', ca: 'Tot el 66 en sec', valeur: '0 mm', detail: `${S.filter((s) => s.rr != null).length} stations` });
    const fort = raf.length && raf[0].v >= 90;
    const vedette = fort ? raf[0].s : tx[0].s;
    const a = fort ? accroche(d, 'raf', raf, vent) : accroche(d, 'tx', tx, vent);
    const e = ['🌡️', '❄️', '💨', '🌧️'];
    const ET_CA = ['El més calorós', 'El més fred', 'La ratxa més forta', 'La pluja'];
    return { ...base, titre: a.fr, sous: `Les extrêmes du 66 · ${quand}`, vedette, cases, mesurees: tx.length,
      texte: composer([`🏆 ${a.fr}`, `📅 ${maj(jour66(d.jour))}`, '', ...cases.map((c, i) => `${e[i]} ${c.titre} : ${c.lieu}, ${c.valeur}`), '', note, '', fort ? QUESTION.raf[0] : QUESTION.tx[0], '', tags]),
      texteCa: composer([`🏆 ${a.ca}`, `📅 ${maj(jourCa(d.jour))}`, '', ...cases.map((c, i) => `${e[i]} ${ET_CA[i]}: ${c.ca}, ${c.valeur}`), '', noteCa, '', fort ? QUESTION.raf[1] : QUESTION.tx[1], '', tags]) };
  }
  if (sujet === 'ecart') {
    let e: Fiche66['ecart'];
    let ca: [string, string] = ['', ''];
    const cat = (nom: string) => S.find((s) => s.nom === nom)?.ca ?? nom;
    if (o.ecart === 'instant') {
      if (!d.contraste) return null;
      const c = d.contraste;
      e = { ...c, quand: `au même moment, à ${heure66(c.h)}` };
      ca = [cat(c.chaud), cat(c.froid)];
    } else {
      const m: Mesure66 = o.ecart === 'maxi' ? 'tx' : 'tn';
      const l = classement(S, m);
      if (l.length < 2) return null;
      const [c, f] = m === 'tx' ? [l[0], l[l.length - 1]] : [l[l.length - 1], l[0]];
      e = { v: Math.round((c.v - f.v) * 10) / 10, chaud: c.s.nom, tChaud: c.v, froid: f.s.nom, tFroid: f.v, quand: m === 'tx' ? 'entre les températures maximales' : 'entre les températures minimales' };
      ca = [c.s.ca, f.s.ca];
    }
    const titre = `${e.chaud} – ${e.froid} : ${degres(e.v)} d’écart !`;
    const quandCa = o.ecart === 'instant' ? 'al mateix moment' : o.ecart === 'maxi' ? 'entre les màximes' : 'entre les mínimes';
    return { ...base, ecart: e, titre, sous: `Le grand écart du 66 · ${quand}`, vedette: S.find((s) => s.nom === e.chaud) ?? null, mesurees: o.ecart === 'instant' ? d.contraste!.stations : tx.length,
      texte: composer([`↕️ ${titre}`, `📅 ${maj(jour66(d.jour))}`, '', `🔥 ${e.chaud} : ${degres(e.tChaud)}`, `🧊 ${e.froid} : ${degres(e.tFroid)}`, `Écart ${e.quand}, dans le même département !`, note, '', 'Vous étiez plutôt team chaud ou team froid ? 👇', '', tags]),
      texteCa: composer([`↕️ ${ca[0]} – ${ca[1]}: ${degres(e.v)} de diferència!`, `📅 ${maj(jourCa(d.jour))}`, '', `🔥 ${ca[0]}: ${degres(e.tChaud)}`, `🧊 ${ca[1]}: ${degres(e.tFroid)}`, `Diferència ${quandCa}, al mateix departament!`, noteCa, '', 'Sou més de calor o de fred? 👇', '', tags]) };
  }
  // Réveil : minimales depuis minuit et températures du moment, journée en cours seulement.
  const mesurees = S.filter((s) => s.tn != null);
  const directes = S.filter((s) => s.t != null);
  if (d.quand !== 'aujourdhui' || !mesurees.length || !directes.length) return null;
  const froides = tn.slice(0, 5);
  const douces = directes.map((s) => ({ s, v: s.t!, rang: 0 })).sort((a, b) => b.v - a.v).slice(0, 5);
  const gelees = mesurees.filter((s) => s.tn! <= 0).length;
  const cinq = mesurees.filter((s) => s.tn! <= -5).length;
  const a = accroche(d, 'tn', tn, vent);
  return { ...base, titre: a.fr, sous: `Le réveil du 66 · ${quand}`, vedette: froides[0].s, froides, douces, gelees, mesurees: mesurees.length,
    texte: composer([`🌅 ${a.fr}`, `📅 ${maj(jour66(d.jour))}, relevé de ${heure66(d.jusqua)}`, '', gelees ? `❄️ Gelée dans ${gelees} station${gelees > 1 ? 's' : ''} sur ${mesurees.length}` : `🌡️ Pas de gelée dans les ${mesurees.length} stations`, cinq > 0 && `🥶 −5°C ou moins : ${cinq} station${cinq > 1 ? 's' : ''}`, `☕ Le plus doux en ce moment : ${douces[0].s.nom}, ${degres(douces[0].v)}`, raf.length > 0 && `💨 Plus forte rafale depuis minuit : ${raf[0].s.nom}, ${ecrire66('raf', raf[0].v)}`, '', QUESTION.tn[0], '', tags]),
    texteCa: composer([`🌅 ${a.ca}`, `📅 ${maj(jourCa(d.jour))}`, '', gelees ? `❄️ Ha gelat a ${gelees} de ${mesurees.length} estacions` : `🌡️ No ha gelat a cap de les ${mesurees.length} estacions`, `☕ On fa menys fred ara: ${douces[0].s.ca}, ${degres(douces[0].v)}`, '', QUESTION.tn[1], '', tags]) };
}
