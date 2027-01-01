/**
 * « Vrai ou faux ? » : des affirmations sur le climat d'une zone (France, région, département), tirées des valeurs mensuelles de Graph
 * depuis 1958 (moyennes des stations de Météo-France de basse altitude). Chaque jour, pour chaque zone, le tirage décide si
 * l'affirmation est vraie ou fausse : la fausse prend le deuxième du classement, pour rester crédible. Calcul pur, partagé par le serveur
 * et l'affiche.
 */
import type { CasesClimat } from './fiche-climat';
import type { MoisZone } from '@/lib/graph/types';

export interface Affirmation {
  id: string;
  /** L'affirmation, telle qu'on la pose (sans point d'interrogation). */
  texte: string;
  vrai: boolean;
  /** La réponse en une phrase, avec le bon chiffre. */
  explication: string;
  /** Le chiffre mis en avant et sa légende. */
  chiffre: string;
  legende: string;
}
export interface VraiFaux {
  zone: string;
  /** « en France », « dans les Pyrénées-Orientales ». */
  chez: string;
  jour: string;
  /** Première année des séries. */
  depuis: number;
  affirmations: Affirmation[];
}

function tirage(s: string): number {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  return (h ^ (h >>> 13)) >>> 0;
}
const virgule = (v: number) => (Math.round(v * 10) / 10).toFixed(1).replace('.', ',').replace('-', '−');
const degres = (v: number) => `${virgule(v)}°C`;
const mm = (v: number) => `${Math.round(v)}\u00a0mm`;
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
/** « de janvier », « d’avril ». */
const deMois = (m: number) => (/^[aeioué]/.test(MOIS[m]) ? `d’${MOIS[m]}` : `de ${MOIS[m]}`);

interface Valeur { a: number; v: number }

/**
 * Affirmations du jour pour une zone, d'après ses valeurs mensuelles depuis `mois.debut` (température moyenne, pluie) :
 * le mois du calendrier en cours (années passées), le mois qui vient de finir face à sa normale 1991-2020, et les années.
 * `jour` (AAAA-MM-JJ, aujourd'hui) fixe le tirage.
 */
export function affirmationsVraiFaux(zone: string, chez: string, mois: MoisZone, jour: string): VraiFaux | null {
  const an = Number(jour.slice(0, 4));
  const m = Number(jour.slice(5, 7)) - 1;
  const vraiOuFaux = (id: string) => tirage(`${jour}|${zone}|${id}`) % 2 === 0;
  const ligne = (a: number) => a - mois.debut;
  /** Valeurs d'un mois pour les années complètes avant `jusqua`. */
  const serie = (champ: 't' | 'r', k: number, jusqua: number): Valeur[] =>
    mois[champ].flatMap((l, i) => (mois.debut + i < jusqua && l[k] != null ? [{ a: mois.debut + i, v: l[k]! }] : []));
  const out: Affirmation[] = [];
  const Chez = chez.charAt(0).toUpperCase() + chez.slice(1);

  /** Le premier du classement, ou le deuxième si le tirage veut une affirmation fausse. */
  const classe = (id: string, l: Valeur[], haut: boolean, texte: (a: number) => string, unite: (v: number) => string, quoi: string, record: string) => {
    if (l.length < 30) return;
    const [r1, r2] = [...l].sort((x, y) => (haut ? y.v - x.v : x.v - y.v));
    // Égalité au dixième (ou à l'unité pour la pluie) : pas de record net, pas d'affirmation.
    if (unite(r1.v) === unite(r2.v)) return;
    const vrai = vraiOuFaux(id);
    out.push({
      id,
      texte: texte(vrai ? r1.a : r2.a),
      vrai,
      explication: vrai ? `Vrai : ${unite(r1.v)} ${quoi} en ${r1.a}, ${record}.` : `Faux : c’est ${r1.a}, avec ${unite(r1.v)} ${quoi}. ${r2.a} est deuxième (${unite(r2.v)}).`,
      chiffre: unite(r1.v),
      legende: `${quoi}, ${r1.a}`,
    });
  };
  const depuisT = mois.debut;
  // Le mois du calendrier en cours, années passées.
  const t = serie('t', m, an);
  const r = serie('r', m, an);
  classe('doux', t, true, (a) => `Le mois ${deMois(m)} le plus doux ${chez} depuis ${depuisT}, c’était en ${a}`, degres, 'de moyenne', 'le plus doux');
  classe('froid', t, false, (a) => `Le mois ${deMois(m)} le plus froid ${chez} depuis ${depuisT}, c’était en ${a}`, degres, 'de moyenne', 'le plus froid');
  classe('pluie', r, true, (a) => `Le mois ${deMois(m)} le plus pluvieux ${chez} depuis ${depuisT}, c’était en ${a}`, mm, 'de pluie', 'le plus arrosé');
  classe('sec', r, false, (a) => `Le mois ${deMois(m)} le plus sec ${chez} depuis ${depuisT}, c’était en ${a}`, mm, 'de pluie', 'le plus sec');
  // Les années complètes : moyenne des 12 mois.
  const annees = mois.t.flatMap((l, i) => (l.every((x) => x != null) && mois.debut + i < an ? [{ a: mois.debut + i, v: l.reduce((s, x) => s + x!, 0) / 12 }] : []));
  classe('annee', annees, true, (a) => `${a} est l’année la plus chaude ${chez} depuis ${depuisT}`, degres, 'de moyenne sur l’année', 'la plus chaude');
  classe('annee-froide', annees, false, (a) => `${a} est l’année la plus froide ${chez} depuis ${depuisT}`, degres, 'de moyenne sur l’année', 'la plus froide');
  // Le mois qui vient de finir face à sa normale 1991-2020 : vrai ou faux selon les relevés (pas de tirage).
  const km = (m + 11) % 12;
  const ak = m === 0 ? an - 1 : an;
  const dernier = mois.t[ligne(ak)]?.[km];
  const normales = serie('t', km, 2021).filter((x) => x.a >= 1991);
  if (dernier != null && normales.length >= 25) {
    const normale = normales.reduce((s, x) => s + x.v, 0) / normales.length;
    const ecart = dernier - normale;
    const chaud = vraiOuFaux('normale');
    if (Math.abs(ecart) >= 0.3) {
      const vrai = chaud ? ecart > 0 : ecart < 0;
      out.push({
        id: 'normale',
        texte: `${Chez}, ${MOIS[km]} ${ak} a été plus ${chaud ? 'doux' : 'froid'} que la normale`,
        vrai,
        explication: `${vrai ? 'Vrai' : 'Faux'} : ${degres(dernier)} de moyenne, pour une normale de ${degres(normale)} (${ecart > 0 ? '+' : '−'}${virgule(Math.abs(ecart)).replace('−', '')}°C).`,
        chiffre: `${ecart > 0 ? '+' : '−'}${virgule(Math.abs(ecart)).replace('−', '')}°C`,
        legende: `écart à la normale 1991-2020, ${MOIS[km]} ${ak}`,
      });
    }
  }
  if (!out.length) return null;
  // L'ordre change chaque jour : la première est celle du jour.
  const debut = tirage(`${jour}|${zone}|ordre`) % out.length;
  return { zone, chez, jour, depuis: depuisT, affirmations: [...out.slice(debut), ...out.slice(0, debut)] };
}

export const titreVraiFaux = () => 'Vrai ou faux ?';
export const sousVraiFaux = (v: VraiFaux) => `Le climat ${v.chez} depuis ${v.depuis} : à vous de jouer`;
export const sourceVraiFaux = (v: VraiFaux) =>
  `Source : Météo-France, moyennes des stations de basse altitude (800 m et moins) ${v.chez}, mois par mois depuis ${v.depuis} ; normales 1991-2020.`;

/** Cases : la question ne donne pas la réponse ; l'affiche des réponses la donne, avec le chiffre. */
export function casesVraiFaux(a: Affirmation, v: VraiFaux, reponse: boolean): CasesClimat {
  const depuis = { nom: 'Depuis', valeur: String(v.depuis), detail: 'relevés mois par mois', ton: 'vent' as const };
  return {
    annee: reponse
      ? [
          { nom: 'La réponse', valeur: a.vrai ? 'Vrai' : 'Faux', detail: a.vrai ? 'l’affirmation est exacte' : 'l’affirmation est fausse', ton: a.vrai ? 'soleil' : 'chaleur' },
          { nom: 'Le chiffre', valeur: a.chiffre, detail: a.legende, ton: a.id === 'pluie' ? 'pluie' : a.id === 'froid' ? 'gel' : 'temperature' },
          depuis,
        ]
      : [{ nom: 'Votre réponse', valeur: 'Vrai ou faux ?', detail: 'en commentaire', ton: 'soleil' }, depuis],
    jours: [],
    records: [],
  };
}

export function texteVraiFaux(a: Affirmation, v: VraiFaux): string {
  return [`❓ Vrai ou faux ?`, '', `${a.texte}.`, '', 'Votre réponse en commentaire 👇', '', `…`, '', `✅ ${a.explication}`, '', `Moyennes des stations de Météo-France ${v.chez} depuis ${v.depuis}.`].join('\n');
}
