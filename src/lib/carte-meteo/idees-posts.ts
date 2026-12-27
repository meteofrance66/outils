import { aLieu as aLieuFr, nombre, typographieFr } from './affiche-textes';
import { DEPARTEMENTS_FR } from './departements-fr';
import { ajouterJours } from './pluie-totale';
import { fiche66, jour66, type Fiche66, type IdSujet66, type Journee66 } from './le66';
import { aLieu, ficheBilan, ficheRecords, periode, type Histo66, type MesureDuel, type StationH } from './le66-suite';
import { nomPropre } from './noms-stations';
import { histoireDuJour, jourEnClair, sujetsAVenir, sujetsPresse, type DonneesPresse, type Sujet } from './studio-presse';
import { sujetVerglas } from './verglas';

/**
 * Studio réseaux sociaux : chaque jour, des idées de posts météo pour les Pyrénées-Orientales, la France et le monde, avec leur texte prêt
 * à coller. Tout part de valeurs mesurées ou de la vigilance officielle ; les questions n'affirment rien. Calcul pur, testé.
 */
export type ZoneIdee = '66' | 'france' | 'monde';
export type FormatIdee = 'Alerte' | 'Classement' | 'Duel' | 'Question' | 'Chiffre du jour' | 'Record' | 'Bilan' | 'Comparaison' | 'Histoire' | 'Prévision';
export type ThemeIdee = 'neige' | 'vent' | 'pluie' | 'froid' | 'chaleur' | 'secheresse' | 'feu' | 'mer' | 'records' | 'soleil';
export interface LigneIdee { nom: string; valeur: string; detail?: string }
export interface Idee {
  /** « jour|sujet » : sert à retenir ce qui a déjà été publié. */
  id: string;
  zone: ZoneIdee; format: FormatIdee; theme?: ThemeIdee;
  titre: string;
  /** Pourquoi ce post a des chances de plaire. */
  pourquoi: string;
  /** Texte pour Facebook et Instagram, puis version courte pour X et Threads. */
  texte: string; court: string; texteCa?: string;
  moment: 'matin' | 'midi' | 'soir';
  note: number;
  /** Visuel simple : lignes, ou grande question ; `sous` est son sous-titre. */
  lignes?: LigneIdee[]; appel?: string; sous?: string;
  /** Page qui fait déjà la vraie affiche. */
  lien?: { href: string; nom: string };
  source: string;
  /** Articles récents des sites suivis qui parlent du même thème. */
  articles?: number;
}

export interface PhenomeneVigilance { nom: string; niveau: number; de: string; a: string }
export interface VigilanceDep { dep: string; niveau: number; phenomenes: PhenomeneVigilance[] }
export interface Vigilance { maj: string; deps: VigilanceDep[] }
export interface PointMonde { id: string; nom: string; pays: string; lat: number; lon: number; alt: number | null; v: number; le: string; releves: number }
export interface VilleMonde { id: string; nom: string; pays: string; t: number; tx: number; tn: number; heures: number }
export interface Monde { maj: string; heures: number; stations: number; chaud: PointMonde[]; froid: PointMonde[]; vent: PointMonde[]; villes: VilleMonde[] }
export interface Veille { maj: string; sites: number; articles: number; articles_po: number; france: Partial<Record<ThemeIdee, number>>; po: Partial<Record<ThemeIdee, number>> }
export interface EntreesIdees {
  /** Aujourd'hui à Paris (AAAA-MM-JJ). */
  jour: string;
  hier66: Journee66 | null; direct66: Journee66 | null; histo: Histo66 | null;
  presse: DonneesPresse | null; monde: Monde | null; veille: Veille | null; vigilance: Vigilance | null;
}

/* ---------- Lectures prudentes ---------- */
const PHENOMENES: Record<string, string> = { 1: 'vent violent', 2: 'pluie-inondation', 3: 'orages', 4: 'crues', 5: 'neige-verglas', 6: 'canicule', 7: 'grand froid', 8: 'avalanches', 9: 'vagues-submersion' };
export const NIVEAUX_VIGILANCE = ['', 'verte', 'jaune', 'orange', 'rouge'];
const H = 3_600_000;

/** Vigilance officielle de Météo-France : départements en jaune ou plus, phénomène par phénomène. Un bulletin de plus de 16 heures est refusé. */
export function lireVigilance(brut: unknown, maintenant: number): Vigilance | null {
  type Item = { begin_time: string; end_time: string; color_id: number };
  type Domaine = { domain_id: string; phenomenon_items?: { phenomenon_id: string; timelaps_items?: Item[] }[] };
  const p = (brut as { carte?: { product?: { update_time?: string; periods?: { timelaps?: { domain_ids?: Domaine[] } }[] } } } | null)?.carte?.product;
  const maj = Date.parse(p?.update_time ?? '');
  if (!p?.periods?.length || !(maintenant - maj < 16 * H && maj - maintenant < H)) return null;
  const deps = new Map<string, Map<string, PhenomeneVigilance>>();
  for (const per of p.periods) for (const d of per.timelaps?.domain_ids ?? []) {
    if (!DEPARTEMENTS_FR[d.domain_id]) continue;
    for (const ph of d.phenomenon_items ?? []) for (const t of ph.timelaps_items ?? []) {
      const nom = PHENOMENES[ph.phenomenon_id];
      if (!(t.color_id >= 2) || !nom || Date.parse(t.end_time) <= maintenant) continue;
      const m = deps.get(d.domain_id) ?? new Map<string, PhenomeneVigilance>();
      deps.set(d.domain_id, m);
      const x = m.get(nom);
      // Les heures annoncées sont celles du niveau le plus fort.
      if (!x || t.color_id > x.niveau) m.set(nom, { nom, niveau: t.color_id, de: t.begin_time, a: t.end_time });
      else if (t.color_id === x.niveau) {
        if (Date.parse(t.begin_time) < Date.parse(x.de)) x.de = t.begin_time;
        if (Date.parse(t.end_time) > Date.parse(x.a)) x.a = t.end_time;
      }
    }
  }
  return {
    maj: new Date(maj).toISOString(),
    deps: [...deps].map(([dep, m]) => {
      const phenomenes = [...m.values()].sort((a, b) => b.niveau - a.niveau);
      return { dep, niveau: phenomenes[0].niveau, phenomenes };
    }).sort((a, b) => b.niveau - a.niveau || a.dep.localeCompare(b.dep)),
  };
}
/** Fichier du monde : refusé s'il a plus de trois heures ou s'il couvre trop peu de stations. */
export function lireMonde(brut: unknown, maintenant: number): Monde | null {
  const m = brut as Monde | null;
  return m && maintenant - Date.parse(m.maj) < 3 * H && m.stations >= 1500 && [m.chaud, m.froid, m.vent, m.villes].every(Array.isArray) ? m : null;
}
export function lireVeille(brut: unknown, maintenant: number): Veille | null {
  const v = brut as Veille | null;
  return v?.france && v.po && maintenant - Date.parse(v.maj) < 12 * H ? v : null;
}

/* ---------- Outils ---------- */
const maj = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const composer = (...l: (string | false | null | undefined)[]) => typographieFr(l.filter((x) => x !== false && x != null).join('\n').replace(/\n{3,}/g, '\n\n'));
/** Pas de décimale à inventer : les aérodromes donnent des degrés entiers. */
const entier = (v: number) => `${Math.round(v) < 0 ? '−' : ''}${Math.abs(Math.round(v))}°C`;
const numeroJour = (iso: string) => Math.floor(Date.parse(`${iso}T12:00:00Z`) / 86_400_000);
const TAGS: Record<ZoneIdee, string> = { '66': '#MétéoPaysCatalan #PyrénéesOrientales', france: '#AlertesMétéo #Météo', monde: '#AlertesMétéo #MétéoMonde' };
/** Version courte : le titre, quelques lignes, la question, sous 270 caractères. */
export function raccourcir(...parties: (string | false | null | undefined)[]): string {
  const l = parties.filter((x): x is string => !!x).map(typographieFr);
  while (l.length > 2 && l.join('\n').length > 270) l.splice(l.length - 2, 1);
  const t = l.join('\n');
  return t.length <= 270 ? t : `${t.slice(0, 268).replace(/\s+\S*$/, '')}…`;
}
const PAYS = new Intl.DisplayNames(['fr'], { type: 'region' });
export function pays(code: string): string {
  try { return PAYS.of(code) ?? code; } catch { return code; }
}
/** « Newman Arpt » → « Newman » ; « Yakutsk/Yakutsk Intl » → « Yakutsk ». */
const NOMS_FR: Record<string, string> = { Yakutsk: 'Iakoutsk', Blagoveshchensk: 'Blagovechtchensk', 'Solander Isl': 'Île Solander', Norne: 'Plateforme de Norne', Draugen: 'Plateforme de Draugen', 'Barra Do Garcas': 'Barra do Garças', 'Berra Do Garcas': 'Barra do Garças' };
export function nomAerodrome(brut: string): string {
  const n = nomBrut(brut);
  return NOMS_FR[n] ?? n.replace(/ Isl$/, ' Island');
}
const nomBrut = (brut: string) => brut.split(/[/,(]/)[0].replace(/\b(arpt|airport|intl|international|regional|rgnl|muni|municipal|field|fld|afb|aws|aero|aerodrome|airfield|mil)\b\.?/gi, '').replace(/\s{2,}/g, ' ').trim() || brut;
/** « à l’Île Solander », « à la Plateforme de Norne ». */
const aMonde = (p: PointMonde) => aLieuFr(ici(p)).replace(/^à (Île)/, 'à l’$1').replace(/^à (Plateforme)/, 'à la $1');
const ici = (p: PointMonde) => `${nomAerodrome(p.nom)} (${pays(p.pays)})`;
const instant = (iso: string) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long', hour: 'numeric', hourCycle: 'h23' }).formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return `${p.weekday} ${Number(p.hour)}h`;
};
const heures = (x: PhenomeneVigilance) => `de ${instant(x.de)} à ${instant(x.a)}`;

/* ---------- Pyrénées-Orientales ---------- */
const LIEN_66 = (sujet: string, plus = '') => ({ href: `/outils/le-66-en-chiffres/?sujet=${sujet}${plus}`, nom: 'Ouvrir l’affiche du 66' });
const SOURCE_66 = 'Météo-France, stations du 66';
interface Epreuve { m: MesureDuel; theme: ThemeIdee; question: string; superlatif: string }
const EPREUVES: Epreuve[] = [
  { m: 'tx', theme: 'chaleur', question: 'où fera-t-il le plus chaud', superlatif: 'plus chaude' },
  { m: 'raf', theme: 'vent', question: 'où le vent soufflera-t-il le plus fort', superlatif: 'plus ventée' },
  { m: 'tn', theme: 'froid', question: 'où fera-t-il le plus froid', superlatif: 'plus froide' },
];
export interface Duel extends Epreuve { a: StationH; b: StationH; va: number; vb: number; jours: number }
/** Deux communes au coude-à-coude sur les 30 derniers jours ; le duel et l'épreuve changent chaque jour. */
export function duelDuJour(h: Histo66, jour: string): Duel | null {
  const n = numeroJour(jour);
  const p = periode(h, '30j');
  if (!p) return null;
  const l = h.stations.filter((s) => (s.alt ?? 0) < 1000);
  for (let k = 0; k < EPREUVES.length; k++) {
    const e = EPREUVES[(n + k) % EPREUVES.length];
    const duels: Duel[] = [];
    l.forEach((a, i) => l.slice(i + 1).forEach((b) => {
      let [va, vb, jours] = [0, 0, 0];
      for (let d = p.i0; d <= p.i1; d++) {
        const [x, y] = [a[e.m][d], b[e.m][d]];
        if (x == null || y == null) continue;
        jours++;
        if (x === y) continue;
        if (e.m === 'tn' ? x < y : x > y) va++;
        else vb++;
      }
      // Il faut un vrai duel : beaucoup de jours comparés, peu d'égalités, et presque autant de victoires de chaque côté.
      if (jours >= 25 && va + vb >= 20 && Math.abs(va - vb) <= 4) duels.push({ ...e, a, b, va, vb, jours });
    }));
    duels.sort((x, y) => Math.abs(x.va - x.vb) - Math.abs(y.va - y.vb) || x.a.nom.localeCompare(y.a.nom, 'fr') || x.b.nom.localeCompare(y.b.nom, 'fr'));
    if (duels.length) return duels[(n * 7) % Math.min(duels.length, 24)];
  }
  return null;
}

/** Idée tirée d'une fiche du « 66 en chiffres » : son texte est déjà vérifié là-bas. */
function deFiche(f: Fiche66 | null | undefined, x: Pick<Idee, 'id' | 'format' | 'pourquoi' | 'moment' | 'note'> & Partial<Idee>): Idee[] {
  if (!f) return [];
  const l = f.texte.split('\n');
  const appel = l.find((t) => t.includes('👇'));
  return [{
    zone: '66', titre: f.titre, sous: f.sous, texte: f.texte, texteCa: f.texteCa, court: raccourcir(l[0], ...(f.cases?.slice(0, 2).map((c) => `${c.titre} : ${c.lieu}, ${c.valeur}`) ?? []), appel), source: SOURCE_66, lien: LIEN_66(f.sujet),
    lignes: f.cases?.map((c) => ({ nom: `${c.titre} : ${c.lieu}`, valeur: c.valeur })), ...x,
  }];
}

interface Question { titre: string; corps?: string; appel: string; /** Mois où la question a un sens (1 à 12). */ mois?: number[] }
const HIVER = [11, 12, 1, 2, 3];
const ETE = [6, 7, 8, 9];
const QUESTIONS: Record<ZoneIdee, Question[]> = {
  '66': [
    { titre: 'Le Canigó vu de chez vous, ça donne quoi ?', corps: 'Mer, plaine ou montagne : on ne le voit jamais sous le même angle.', appel: 'Postez votre photo avec le nom de votre commune ! 📸👇' },
    { titre: 'Tramontane : quel objet s’est déjà envolé de votre jardin ?', corps: 'Trampoline, parasol, poubelle du voisin… On veut les détails.', appel: 'Racontez votre meilleure histoire ! 👇' },
    { titre: 'Votre commune en trois émojis météo ?', corps: 'Exemple : 💨💨☀️', appel: 'Les autres doivent deviner où vous habitez ! 👇' },
    { titre: 'Mer ou montagne ?', corps: 'Dans le 66, on peut avoir les deux dans la même journée.', appel: 'Vous partez où en premier ? 👇' },
    { titre: 'Quel est le village le plus venté du 66, selon vous ?', corps: 'On comparera vos réponses avec les stations de Météo-France.', appel: 'Un seul nom par personne ! 👇' },
    { titre: 'Il fait combien chez vous, là, maintenant ?', corps: 'On veut le relevé de toutes les communes du 66, du littoral à la Cerdagne.', appel: 'Commune + température, c’est parti ! 👇' },
    { titre: 'Quel mot catalan utilisez-vous pour parler du temps ?', corps: 'Tramuntana, marinada, xafogor…', appel: 'Complétez la liste ! 👇' },
    { titre: 'Le plus bel endroit du 66 pour un lever de soleil ?', appel: 'Donnez votre coin… ou gardez-le secret ! 👇' },
    { titre: 'Team tramontane ou team marinade ?', corps: 'Le vent du nord-ouest qui nettoie le ciel, ou celui de la mer qui amène l’humidité.', appel: 'Choisissez votre camp ! 👇' },
    { titre: 'Chauffage allumé ou pas encore ?', corps: 'Du littoral à la Cerdagne, les réponses risquent d’être très différentes.', appel: 'Dites-nous votre commune ! 👇', mois: [10, 11, 12, 1, 2, 3, 4] },
    { titre: 'Premier café en terrasse de l’année : trop tôt ?', appel: 'Votre commune et votre verdict ! ☕👇', mois: [1, 2, 3] },
    { titre: 'Qui voit la neige depuis sa fenêtre ?', appel: 'Une photo et le nom de votre commune ! 📸👇', mois: HIVER },
    { titre: 'Votre meilleure astuce contre la chaleur, version catalane ?', appel: 'On fera la liste ! 👇', mois: ETE },
  ],
  france: [
    { titre: 'Votre météo préférée ?', corps: '1. Grand soleil\n2. Pluie, au chaud à la maison\n3. Neige\n4. Orage à la fenêtre', appel: 'Votre numéro en commentaire ! 👇' },
    { titre: 'Une photo du ciel, un département', corps: 'On fait le tour de France des ciels du jour.', appel: 'Postez la vôtre avec le numéro de votre département ! 📸👇' },
    { titre: 'Quel phénomène météo vous impressionne le plus ?', corps: 'Orage, tempête, brouillard, neige, canicule…', appel: 'Un seul choix ! 👇' },
    { titre: 'Quelle région a le meilleur climat de France ?', corps: 'Attention, débat sensible.', appel: 'Défendez la vôtre ! 👇' },
    { titre: 'Quel dicton météo vous répétait-on enfant ?', appel: 'On garde les plus beaux pour un prochain post ! 👇' },
    { titre: 'Quel événement météo n’oublierez-vous jamais ?', corps: 'Un orage, une tempête, une neige, une canicule…', appel: 'L’année et le lieu ! 👇' },
    { titre: 'Pluie : parapluie, capuche ou rien du tout ?', appel: 'Assumez votre choix, et votre département ! 👇' },
    { titre: 'La neige : on en rêve ou on la redoute ?', appel: 'Votre avis et votre département ! 👇', mois: HIVER },
    { titre: 'Climatisation, ventilateur ou volets fermés ?', appel: 'Votre méthode ! 👇', mois: ETE },
  ],
  monde: [
    { titre: 'Vous préférez 40°C ou -20°C ?', corps: 'Une journée entière dehors, pas de triche.', appel: 'Votre choix, et pourquoi ! 👇' },
    { titre: 'La température la plus extrême que vous ayez vécue ?', corps: 'Chaud ou froid, en France ou au bout du monde.', appel: 'Le lieu et le chiffre ! 👇' },
    { titre: 'Quel pays a le climat idéal, selon vous ?', appel: 'Un seul pays par personne ! 👇' },
    { titre: 'Des abonnés à l’étranger ?', corps: 'On aimerait connaître la météo de là où vous êtes.', appel: 'Pays + température ! 🌍👇' },
    { titre: 'Mousson, blizzard ou tempête de sable : lequel vous intrigue le plus ?', appel: 'On fera un post sur le gagnant ! 👇' },
  ],
};
function question(zone: ZoneIdee, jour: string): Idee {
  const mois = Number(jour.slice(5, 7));
  const l = QUESTIONS[zone].filter((q) => !q.mois || q.mois.includes(mois));
  const q = l[numeroJour(jour) % l.length];
  return {
    id: `question-${zone}`, zone, format: 'Question', moment: 'soir', note: 50, titre: typographieFr(q.titre), sous: q.corps && typographieFr(q.corps.replace(/\n/g, ' ')), appel: typographieFr(q.appel.replace(/[^\p{L}\p{N}\p{P}\p{Zs}+]/gu, '').trim()),
    pourquoi: 'Les questions et les jeux attirent bien plus de commentaires que les bulletins. Répondez vite aux premières réponses.',
    texte: composer(`❓ ${q.titre}`, '', q.corps, '', q.appel, '', TAGS[zone]), court: raccourcir(`❓ ${q.titre}`, q.corps, q.appel), source: 'Question ouverte, sans chiffre à vérifier',
  };
}

/** Alerte officielle : seulement à partir de l'orange. */
function alerte(zone: '66' | 'france', deps: VigilanceDep[], v: Vigilance): Idee[] {
  const forts = deps.filter((d) => d.niveau >= 3);
  if (!forts.length) return [];
  const rouge = forts.some((d) => d.niveau === 4);
  const bulletin = `Bulletin Météo-France du ${new Date(v.maj).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' })}`;
  const e = rouge ? '🔴' : '🟠';
  const base = {
    zone, format: 'Alerte' as const, moment: 'matin' as const, note: rouge ? 200 : 180, source: 'Vigilance officielle de Météo-France', lien: { href: 'https://vigilance.meteofrance.fr/', nom: 'Vérifier la vigilance officielle' },
    pourquoi: 'C’est ce que les gens partagent le plus. À publier tout de suite, sans humour, et à corriger à chaque nouveau bulletin.',
  };
  if (zone === '66') {
    const ph = forts[0].phenomenes.filter((x) => x.niveau >= 3);
    const titre = `Vigilance ${NIVEAUX_VIGILANCE[forts[0].niveau]} ${ph.map((x) => x.nom).join(', ')} dans les Pyrénées-Orientales`;
    return [{
      ...base, id: 'alerte-66', titre: typographieFr(titre), lignes: ph.map((x) => ({ nom: maj(x.nom), valeur: NIVEAUX_VIGILANCE[x.niveau], detail: heures(x) })),
      texte: composer(`${e} ${titre}`, '', ...ph.map((x) => `⏰ ${maj(x.nom)} : ${heures(x)}`), '', 'Suivez les consignes de Météo-France et de la préfecture. En cas d’urgence : 112.', '', bulletin, 'À jour sur vigilance.meteofrance.fr', '', 'Partagez pour prévenir vos proches.', '', TAGS['66']),
      court: raccourcir(`${e} ${titre}`, maj(heures(ph[0])), 'À suivre sur vigilance.meteofrance.fr'),
    }];
  }
  const parNom = new Map<string, string[]>();
  for (const d of forts) for (const x of d.phenomenes) if (x.niveau >= 3) parNom.set(x.nom, [...(parNom.get(x.nom) ?? []), `${DEPARTEMENTS_FR[d.dep]} (${d.dep})`]);
  const titre = `${forts.length} département${forts.length > 1 ? 's' : ''} en vigilance ${!rouge ? 'orange' : forts.every((d) => d.niveau === 4) ? 'rouge' : 'orange ou rouge'}`;
  return [{
    ...base, id: 'alerte-france', titre, lignes: [...parNom].map(([nom, l]) => ({ nom: maj(nom), valeur: `${l.length}`, detail: l.slice(0, 5).join(', ') })),
    texte: composer(`${e} ${titre}`, '', ...[...parNom].map(([nom, l]) => `▪️ ${maj(nom)} : ${l.join(', ')}`), '', 'Limitez vos déplacements si vous êtes concernés et suivez les consignes officielles.', '', bulletin, 'À jour sur vigilance.meteofrance.fr', '', TAGS.france),
    court: raccourcir(`${e} ${titre}`, [...parNom].map(([nom, l]) => `${maj(nom)} : ${l.length}`).join(', '), 'À suivre sur vigilance.meteofrance.fr'),
  }];
}

function idees66(e: EntreesIdees): Idee[] {
  const l: Idee[] = [];
  const h = e.hier66;
  const o = { n: 5, ecart: 'maxi' as const };
  const v66 = e.vigilance?.deps.find((d) => d.dep === '66');
  if (v66) l.push(...alerte('66', [v66], e.vigilance!));
  if (h?.complete) {
    const fiche = (s: IdSujet66) => fiche66(h, s, o);
    const maxi = (c: 'raf' | 'rr') => Math.max(0, ...h.stations.map((s) => s[c] ?? 0));
    l.push(...deFiche(fiche('extremes'), { id: 'extremes', format: 'Classement', moment: 'matin', note: 76, theme: maxi('raf') >= 90 ? 'vent' : undefined, pourquoi: 'Votre rendez-vous du matin : chacun cherche sa commune, et la commune en vedette partage.' }));
    const ec = fiche('ecart');
    if (ec?.ecart && ec.ecart.v >= 12) {
      l.push(...deFiche(ec, {
        id: 'ecart', format: 'Comparaison', moment: 'midi', note: 44 + ec.ecart.v, pourquoi: 'De la mer à la haute montagne : un grand écart dans le même département surprend, donc se partage.',
        lignes: [{ nom: ec.ecart.chaud, valeur: `${nombre(ec.ecart.tChaud)}°C` }, { nom: ec.ecart.froid, valeur: `${nombre(ec.ecart.tFroid)}°C` }],
      }));
    }
    const [vent, pluie] = [maxi('raf') >= 60 ? fiche('vent') : null, maxi('rr') >= 5 ? fiche('pluie') : null];
    l.push(...deFiche(vent, { id: 'vent-66', format: 'Chiffre du jour', theme: 'vent', moment: 'midi', note: 34 + maxi('raf') * 0.4, pourquoi: 'Le vent est le personnage principal du 66 : c’est l’un des sujets météo les plus partagés.', lignes: vent?.liste.map((r) => ({ nom: r.s.nom, valeur: `${Math.round(r.v)} km/h` })) }));
    l.push(...deFiche(pluie, { id: 'pluie-66', format: 'Chiffre du jour', theme: 'pluie', moment: 'matin', note: 48 + Math.min(35, maxi('rr') / 3), pourquoi: 'La pluie est attendue ici : les gens comparent avec leur pluviomètre.', lignes: pluie?.liste.map((r) => ({ nom: r.s.nom, valeur: `${nombre(r.v)} mm` })) }));
  }
  const reveil = e.direct66 && fiche66(e.direct66, 'reveil', o);
  if (reveil && (reveil.gelees ?? 0) > 0) {
    l.push(...deFiche(reveil, { id: 'reveil', format: 'Classement', theme: 'froid', moment: 'matin', note: 52 + Math.min(14, reveil.gelees!), lignes: reveil.froides?.map((x) => ({ nom: x.s.nom, valeur: `${nombre(x.v)}°C` })), pourquoi: 'Au réveil, les gens regardent leur thermomètre : c’est le moment de leur demander leur température.' }));
  }
  /** Pas de légèreté pendant une vigilance orange ou rouge. */
  const calme = !(v66 && v66.niveau >= 3);
  if (e.histo) {
    const d = calme ? duelDuJour(e.histo, e.jour) : null;
    if (d) {
      // La minimale du jour est déjà faite le matin : le duel du froid porte sur la nuit qui vient, et se publie le soir.
      const nuit = d.m === 'tn';
      const quand = maj(jour66(nuit ? ajouterJours(e.jour, 1) : e.jour));
      const titre = `Duel catalan : ${d.question}, ${aLieu(d.a.nom)} ou ${aLieu(d.b.nom)} ?`;
      l.push({
        id: `duel-${d.a.id}-${d.b.id}-${d.m}`, zone: '66', format: 'Duel', theme: d.theme, moment: nuit ? 'soir' : 'matin', note: 68, sous: quand, titre: typographieFr(titre), source: SOURCE_66,
        pourquoi: `Les duels font parler. Celui-ci est serré : ${d.va} à ${d.vb} sur ${d.jours} jours comparés.`,
        lignes: [{ nom: d.a.nom, valeur: `${d.va}`, detail: 'fois devant en 30 jours' }, { nom: d.b.nom, valeur: `${d.vb}`, detail: 'fois devant en 30 jours' }],
        texte: composer(`⚔️ ${titre}`, `📅 ${quand}${nuit ? ', au plus froid du matin' : ''}`, '', `Sur les 30 derniers jours : ${d.va === d.vb ? `égalité parfaite, ${d.va} fois la ${d.superlatif} chacune` : `${d.a.nom} ${d.va} fois la ${d.superlatif}, ${d.b.nom} ${d.vb} fois`}.`, '', `🔴 ${d.a.nom}`, `🟡 ${d.b.nom}`, '', 'Votre pronostic, et à combien ? 👇', '', `${TAGS['66']} #DuelCatalan`),
        court: raccourcir(`⚔️ ${titre}`, `Score sur 30 jours : ${d.va} à ${d.vb}.`, 'Votre pronostic, et à combien ? 👇'),
        lien: LIEN_66('duel', `&a=${d.a.id}&b=${d.b.id}&mesure=${d.m}&moment=matin`),
      });
    }
    const p1 = periode(e.histo, '1j');
    const rec = p1 && ficheRecords(e.histo, e.histo.stations, p1, 5, false);
    l.push(...deFiche(rec, { id: 'records-66', format: 'Record', theme: 'records', moment: 'matin', note: 88, lignes: rec ? [...(rec.heros ? [{ nom: rec.heros.nom, valeur: rec.heros.valeur }] : []), ...(rec.lignes ?? []).map((x) => ({ nom: x.nom, valeur: x.valeur, detail: x.info }))] : undefined, pourquoi: 'Un record local fait la fierté de la commune. Gardez « à vérifier » tant que Météo-France ne l’a pas contrôlé.' }));
    // Le lundi, la semaine ; en début de mois, le mois ; à partir du 28 décembre, l'année.
    const lundi = new Date(`${e.jour}T12:00:00Z`).getUTCDay() === 1;
    const [mm, jj] = [e.jour.slice(5, 7), Number(e.jour.slice(8))];
    const bilans = [
      { id: mm === '12' && jj >= 28 ? ('annee' as const) : mm === '01' && jj <= 5 && e.histo.fin >= e.jour.slice(0, 4) ? ('anneepassee' as const) : null, note: 82 },
      { id: jj <= 3 && e.histo.fin >= `${e.jour.slice(0, 8)}01` ? ('moispasse' as const) : null, note: 74 },
      { id: lundi ? ('semaine' as const) : null, note: 66 },
    ];
    for (const { id, note } of bilans) {
      const p = id && periode(e.histo, id);
      l.push(...deFiche(p && ficheBilan(e.histo, e.histo.stations, p), { id: `bilan-${id}`, format: 'Bilan', moment: 'midi', note, lien: LIEN_66('bilan', `&periode=${id}`), pourquoi: note === 82 ? 'Le bilan de l’année ne sert qu’une fois : c’est maintenant.' : 'Un bilan à date fixe crée un rendez-vous et fait remonter des souvenirs.' }));
    }
  }
  if (calme) l.push(question('66', e.jour));
  return l;
}

/* ---------- France ---------- */
const APPEL_FRANCE: Record<ThemeIdee, string> = {
  vent: 'Ça souffle comment chez vous ? 👇', pluie: 'Combien dans votre pluviomètre ? 👇', froid: 'Il a fait combien chez vous au plus froid ? 👇', chaleur: 'Et chez vous, il a fait combien ? 👇', neige: 'De la neige chez vous ? Une photo ! 📸👇',
  secheresse: 'Elle remonte à quand, la dernière vraie pluie chez vous ? 👇', records: 'Vous l’avez senti chez vous ? 👇', soleil: 'Ciel bleu ou grisaille chez vous ? 👇', mer: 'Vous irez voir la mer ? 👇', feu: 'Restez prudents.',
};
/** Questions propres à certains sujets. */
const APPEL_SUJET: Record<string, string> = { 'sans-gel': 'Et chez vous, il a déjà gelé cette saison ? 👇', normale: 'Ça se sent chez vous ? 👇', contraste: 'Et chez vous, il fait combien en ce moment ? 👇' };
const EMOJI: Record<ThemeIdee, string> = { vent: '💨', pluie: '🌧️', froid: '❄️', chaleur: '🌡️', neige: '🌨️', secheresse: '🏜️', records: '🏆', soleil: '☀️', mer: '🌊', feu: '🔥' };
export function themeDuSujet(s: Pick<Sujet, 'rubrique' | 'couleur'>): ThemeIdee {
  const r = s.rubrique;
  if (/^Records/.test(r)) return 'records';
  if (r === 'Vent') return 'vent';
  if (r === 'Mer') return 'mer';
  if (r === 'Sans pluie') return 'secheresse';
  if (/^Pluie/.test(r)) return 'pluie';
  if (r === 'Soleil') return 'soleil';
  if (r === 'Gel' || /verglas/i.test(r)) return 'froid';
  return s.couleur === '#1d4ed8' ? 'froid' : 'chaleur';
}
const POURQUOI_FRANCE: Record<string, string> = {
  'Records battus': 'Un record se partage bien, avec son ancien chiffre et son année. Dites qu’il est provisoire tant qu’il n’est pas contrôlé.',
  'Records possibles': 'Annoncer avant les autres, en restant prudent : « possible », jamais « certain ».',
  'Écart à la normale': 'Un seul chiffre qui répond à la question « est-ce normal pour la saison ? ».',
  Contraste: 'Deux villes, deux ambiances au même moment : facile à comprendre et à partager.',
  Soleil: 'Le soleil et la grisaille touchent tout le monde : chacun a un avis.',
  Mer: 'Un rendez-vous connu à l’avance : le post peut être préparé tranquillement.',
};
function ideesFrance(e: EntreesIdees): Idee[] {
  const l: Idee[] = e.vigilance ? alerte('france', e.vigilance.deps, e.vigilance) : [];
  const d = e.presse;
  if (d) {
    const proche = (iso: string) => (Date.parse(iso) - Date.parse(e.jour)) / 86_400_000 <= 7;
    const sujets = [
      ...sujetsPresse(d, d.stations, d.records, 'en France', true),
      ...(d.verglas ? sujetVerglas(d.verglas, d.verglas.points, 'en France', true, 1000) : []),
      ...sujetsAVenir(d.menaces, d.marees.filter((m) => proche(m.pic)), true).map((s) => ({ ...s, note: Math.min(s.note, 74) })),
    ].sort((a, b) => b.note - a.note);
    const vus = new Set<string>();
    for (const s of sujets) {
      // Un sujet par rubrique : la liste reste variée.
      if (vus.has(s.rubrique) || vus.size >= 7) continue;
      vus.add(s.rubrique);
      const theme = themeDuSujet(s);
      const mer = s.rubrique === 'Mer';
      const prevu = s.rubrique === 'Records possibles' || mer || /verglas/i.test(s.rubrique);
      const appel = s.rubrique === 'Records possibles' ? 'Vous y croyez ? 👇' : /verglas/i.test(s.rubrique) ? 'Prudence sur la route. Partagez pour prévenir vos proches.' : APPEL_SUJET[s.id] ?? APPEL_FRANCE[theme];
      l.push({
        id: `fr-${s.id}`, zone: 'france', theme, titre: s.titre, moment: s.id.endsWith('h') || s.id === 'normale' ? 'matin' : 'midi', note: 30 + s.note * 0.6,
        format: prevu ? 'Prévision' : theme === 'records' ? 'Record' : s.rubrique === 'Contraste' ? 'Comparaison' : 'Chiffre du jour',
        pourquoi: POURQUOI_FRANCE[s.rubrique] ?? 'Un chiffre fort, un lieu, et une question pour lancer les commentaires.',
        source: mer ? 'Coefficients calculés pour Brest' : prevu ? 'Prévisions Alertes-Météo' : 'Météo-France',
        texte: composer(`${EMOJI[theme]} ${s.titre}`, '', s.texte, '', appel, '', TAGS.france), court: raccourcir(`${EMOJI[theme]} ${s.titre}`, appel),
        lien: s.carte ? { href: `/outils/studio-presse/?carte=${s.carte}`, nom: 'Ouvrir la carte' } : s.lien,
      });
    }
    const h = histoireDuJour(d.stations, true);
    if (h) {
      const quand = jourEnClair(d.jour).split(' ').slice(1).join(' ');
      const ligne = (nom: string, t: string) => { const i = t.indexOf('°C') + 2; return { nom, valeur: t.slice(0, i), detail: t.slice(i).trim() }; };
      l.push({
        id: 'histoire', zone: 'france', format: 'Histoire', theme: 'records', moment: 'midi', note: 56, titre: `Un ${quand} dans l’histoire`, source: 'Météo-France',
        pourquoi: 'Le passé rassemble : les anciens racontent, les autres s’étonnent. Fonctionne même un jour sans actualité.',
        lignes: [ligne('Le plus chaud', h.haut), ligne('Le plus froid', h.bas)], lien: { href: '/outils/studio-presse/?carte=record-maxi-jour', nom: 'Ouvrir la carte' },
        texte: composer(`📜 Un ${quand} dans l’histoire`, '', `🔥 Le plus chaud : ${h.haut}`, `🧊 Le plus froid : ${h.bas}`, '', 'Parmi les stations suivies, à moins de 1000 m d’altitude.', '', 'Vous vous souvenez de ces années-là ? 👇', '', TAGS.france),
        court: raccourcir(`📜 Un ${quand} dans l’histoire`, `🔥 ${h.haut}`, `🧊 ${h.bas}`, 'Vous vous en souvenez ? 👇'),
      });
    }
    // Nord contre sud, sur la dernière journée complète.
    const de = (dep: string, nom: RegExp) => d.stations.find((s) => s.dep === dep && nom.test(nomPropre(s.nom)) && s.txh != null);
    const [nord, sud] = [de('59', /^Lille/), de('66', /^Perpignan/)];
    if (nord && sud) {
      const ec = Math.round((sud.txh! - nord.txh!) * 10) / 10;
      const [s, n] = [`${nombre(sud.txh!)}°C`, `${nombre(nord.txh!)}°C`];
      const titre = ec > 0 ? `Lille – Perpignan : ${nombre(ec)}°C d’écart` : `Il a fait plus chaud à Lille qu’à Perpignan : ${nombre(-ec)}°C d’écart`;
      if (Math.abs(ec) >= 5) {
        l.push({
          id: 'nord-sud', zone: 'france', format: 'Comparaison', theme: 'chaleur', moment: 'soir', note: 42 + Math.abs(ec) * 1.5 + (ec < 0 ? 20 : 0), titre: typographieFr(titre), source: 'Météo-France',
          pourquoi: 'Le match nord-sud : deux villes que tout le monde connaît, et chacun défend la sienne.', lignes: [{ nom: 'Perpignan', valeur: s }, { nom: 'Lille', valeur: n }],
          texte: composer(`🧭 ${titre}`, `📅 ${maj(jourEnClair(d.hier))}, températures maximales`, '', `▪️ Perpignan : ${s}`, `▪️ Lille : ${n}`, '', 'Vous êtes plutôt nord ou sud ? 👇', '', TAGS.france), court: raccourcir(`🧭 ${titre}`, `Maximales : ${s} et ${n}.`, 'Plutôt nord ou sud ? 👇'),
        });
      }
    }
  }
  l.push(question('france', e.jour));
  return l;
}

/* ---------- Monde ---------- */
/** Un seul lieu par pays, pour un vrai tour du monde. */
const parPays = (x: PointMonde[]) => x.filter((p, i) => x.findIndex((q) => q.pays === p.pays) === i).slice(0, 5);
function ideesMonde(e: EntreesIdees): Idee[] {
  const m = e.monde;
  const l: Idee[] = [];
  if (m && m.heures >= 20) {
    const parmi = `Parmi ${(Math.floor(m.stations / 100) * 100).toLocaleString('fr-FR')} stations suivies, hors Antarctique, sur 24 heures.`;
    const base = { zone: 'monde' as const, source: 'Aérodromes du monde (NOAA), 24 heures, hors Antarctique' };
    const [c, f, v] = [m.chaud[0], m.froid[0], m.vent[0]];
    if (c && f) {
      const t = `${Math.round(c.v - f.v)}°C d’écart sur la planète en 24 heures`;
      l.push({
        ...base, id: 'monde-ecart', format: 'Comparaison', moment: 'soir', note: 74, titre: t, pourquoi: 'Le chiffre donne le vertige, et chacun imagine sa valise. C’est le post « monde » le plus facile à partager.',
        lignes: [{ nom: ici(c), valeur: entier(c.v), detail: 'le plus chaud' }, { nom: ici(f), valeur: entier(f.v), detail: 'le plus froid' }],
        texte: composer(`🌍 ${t} !`, '', `🔥 Le plus chaud : ${ici(c)}, ${entier(c.v)}`, `🧊 Le plus froid : ${ici(f)}, ${entier(f.v)}`, '', parmi, '', 'Vous partez où ? 👇', '', TAGS.monde),
        court: raccourcir(`🌍 ${t} !`, `🔥 ${ici(c)} : ${entier(c.v)}`, `🧊 ${ici(f)} : ${entier(f.v)}`, 'Vous partez où ? 👇'),
      });
    }
    const classements = [
      { id: 'monde-froid', theme: 'froid' as const, liste: parPays(m.froid), mot: 'froid', e: '🧊', appel: 'Votre record de froid à vous ? 👇', note: 45 + Math.max(0, -(f?.v ?? 0) - 25) * 0.7 },
      { id: 'monde-chaud', theme: 'chaleur' as const, liste: parPays(m.chaud), mot: 'chaud', e: '🔥', appel: 'Vous tiendriez combien de temps ? 👇', note: 45 + Math.max(0, (c?.v ?? 0) - 38) * 3 },
    ];
    for (const x of classements) {
      if (x.liste.length < 3) continue;
      const t = `Le plus ${x.mot} du monde en 24 heures : ${entier(x.liste[0].v)} ${aMonde(x.liste[0])}`;
      l.push({
        ...base, id: x.id, format: 'Classement', theme: x.theme, moment: 'soir', note: x.note, titre: typographieFr(t), pourquoi: 'Un classement de pays surprend et fait voyager ; un seul lieu par pays, pour varier.',
        lignes: x.liste.map((p) => ({ nom: ici(p), valeur: entier(p.v) })),
        texte: composer(`${x.e} ${t}`, '', 'Le classement, un lieu par pays :', ...x.liste.map((p, i) => `${i + 1}. ${ici(p)} : ${entier(p.v)}`), '', parmi, '', x.appel, '', TAGS.monde),
        court: raccourcir(`${x.e} ${t}`, x.liste.slice(1, 3).map((p) => `${ici(p)} : ${entier(p.v)}`).join(', '), x.appel),
      });
    }
    if (v && v.v >= 100) {
      const t = `Vent dans le monde : une rafale de ${v.v} km/h ${aMonde(v)}`;
      const liste = parPays(m.vent);
      l.push({
        ...base, id: 'monde-vent', format: 'Chiffre du jour', theme: 'vent', moment: 'soir', note: 34 + v.v * 0.25, titre: typographieFr(t), pourquoi: 'À comparer avec les rafales de chez nous : tout le monde a un repère.', lignes: liste.map((p) => ({ nom: ici(p), valeur: `${p.v} km/h` })),
        texte: composer(`🌬️ ${t}`, '', 'Les plus fortes rafales, un lieu par pays :', ...liste.map((p, i) => `${i + 1}. ${ici(p)} : ${p.v} km/h`), '', parmi.replace('.', ', à moins de 1500 m d’altitude.'), '', 'La plus forte rafale que vous ayez vécue ? 👇', '', TAGS.monde),
        court: raccourcir(`🌬️ ${t}`, 'La plus forte rafale que vous ayez vécue ? 👇'),
      });
    }
    const villes = m.villes.filter((x) => x.heures >= 12);
    // Une maximale ne vaut que sur une journée entière de relevés.
    const entieres = villes.filter((x) => x.heures >= 22);
    const perp = entieres.find((x) => x.nom === 'Perpignan');
    // Même maximale à un degré près, loin de France : la surprise vient de la distance.
    const memes = perp ? entieres.filter((x) => x.pays !== 'FR' && Math.abs(x.tx - perp.tx) <= 1).sort((a, b) => Math.abs(a.tx - perp.tx) - Math.abs(b.tx - perp.tx)).slice(0, 4) : [];
    if (perp && memes.length >= 2) {
      const t = `Il a fait aussi ${perp.tx >= 28 ? 'chaud' : perp.tx >= 12 ? 'doux' : 'froid'} à Perpignan qu’${aLieuFr(memes[0].nom)} et ${aLieuFr(memes[1].nom)}`;
      const liste = [perp, ...memes].map((x) => ({ nom: `${x.nom} (${pays(x.pays)})`, valeur: entier(x.tx) }));
      l.push({
        ...base, id: 'monde-perpignan', format: 'Comparaison', theme: 'chaleur', moment: 'midi', note: 62, titre: typographieFr(t), pourquoi: 'Le monde vu du pays catalan : un angle que les grandes pages météo n’ont pas.', lignes: liste,
        texte: composer(`🌍 ${t} !`, '', 'Températures maximales sur 24 heures, à un degré près :', ...liste.map((x) => `▪️ ${x.nom} : ${x.valeur}`), '', 'Vous échangeriez votre place ? 👇', '', `${TAGS.monde} #Perpignan`), court: raccourcir(`🌍 ${t} !`, `À Perpignan : ${entier(perp.tx)} au plus chaud.`, 'Vous échangeriez votre place ? 👇'),
      });
    }
    if (villes.length >= 12) {
      const tri = [...villes].sort((a, b) => b.t - a.t);
      const n = numeroJour(e.jour);
      const milieu = tri.slice(2, -2);
      const choix = [...new Set([tri[0], milieu[n % milieu.length], milieu[(n * 5 + 7) % milieu.length], tri[tri.length - 1]])].sort((a, b) => b.t - a.t);
      l.push({
        ...base, id: 'monde-valise', format: 'Question', moment: 'soir', note: 58, titre: typographieFr(`Votre valise est prête : ${choix[0].nom} ou ${choix[choix.length - 1].nom} ?`), pourquoi: 'Un choix simple, que l’on fait en une seconde : idéal pour les commentaires.', lignes: choix.map((x) => ({ nom: x.nom, valeur: entier(x.t) })),
        texte: composer('🧳 Vous partez tout de suite. Vous choisissez quoi ?', '', ...choix.map((x, i) => `${i + 1}. ${x.nom} : ${entier(x.t)} en ce moment`), '', 'Votre numéro en commentaire ! 👇', '', TAGS.monde), court: raccourcir('🧳 Vous partez tout de suite. Vous choisissez quoi ?', choix.map((x) => `${x.nom} ${entier(x.t)}`).join(' · '), 'Votre choix ? 👇'),
      });
    }
  }
  l.push(question('monde', e.jour));
  return l;
}

/** Toutes les idées du jour, de la plus forte à la plus faible. */
export function ideesDuJour(e: EntreesIdees): Idee[] {
  const l = [...idees66(e), ...ideesFrance(e), ...ideesMonde(e)].map((i): Idee => {
    const n = i.theme && i.zone !== 'monde' ? ((i.zone === '66' ? e.veille?.po : e.veille?.france)?.[i.theme] ?? 0) : 0;
    return { ...i, id: `${e.jour}|${i.id}`, note: Math.round(i.note + Math.min(12, n * 3)), ...(n ? { articles: n } : {}) };
  });
  // Un format déjà placé plus haut dans la même zone recule, pour varier.
  const vus = new Set<string>();
  return l
    .sort((a, b) => b.note - a.note)
    .map((i) => {
      const cle = `${i.zone}|${i.format}`;
      const deja = vus.has(cle);
      vus.add(cle);
      return deja && i.format !== 'Alerte' ? { ...i, note: i.note - 12 } : i;
    })
    .sort((a, b) => b.note - a.note);
}

/** Ce qui a été publié, retenu par le navigateur. */
export interface Publie { id: string; zone: ZoneIdee; format: FormatIdee; titre: string }
const PROGRAMME: { zone: ZoneIdee; heure: string }[] = [{ zone: '66', heure: '8h' }, { zone: 'france', heure: '12h' }, { zone: 'monde', heure: '18h30' }];
/** Un post par zone : la meilleure idée non publiée, en évitant le format des deux derniers jours. */
export function programme(idees: Idee[], publies: Publie[], jour: string): { zone: ZoneIdee; heure: string; idee: Idee | null }[] {
  const faits = new Set(publies.map((p) => p.id));
  const recents = publies.filter((p) => { const e = numeroJour(jour) - numeroJour(p.id.slice(0, 10)); return e === 1 || e === 2; });
  return PROGRAMME.map(({ zone, heure }) => {
    const note = (i: Idee) => i.note - (i.format !== 'Alerte' && recents.some((p) => p.zone === zone && p.format === i.format) ? 25 : 0);
    const [idee = null] = idees.filter((i) => i.zone === zone && !faits.has(i.id)).sort((a, b) => note(b) - note(a));
    return { zone, heure: idee?.format === 'Alerte' ? 'tout de suite' : heure, idee };
  });
}
