/**
 * « Le passé face à la prévision » : un épisode célèbre de froid, de neige ou de chaleur en France (Rétrospective, réanalyse SIM2 et
 * relevés de Météo-France), et la question « Est-ce possible ces prochains jours ? », tranchée par la prévision des 10 jours de
 * l'indicateur thermique (moyenne des départements, comme les moyennes des stations de la Rétrospective).
 */
import { typographieFr } from './affiche-textes';
import { DEPARTEMENTS_FR } from './departements-fr';
import type { CaseClimat, CasesClimat } from './fiche-climat';
import type { Indicateur, JourIndicateur } from './indicateur-thermique';
import { anniversairesRetro, EPISODES_CELEBRES, type DonneesRetro, type EpisodeCelebre, type FaitsRetro } from './retro';

/** Épisodes proposés : France entière, froid, neige ou chaleur (la prévision est nationale). */
export const EPISODES_PASSE = EPISODES_CELEBRES.filter((e) => e.zone === 'france' && (e.type === 'froid' || e.type === 'neige' || e.type === 'chaleur'));

/** Épisode proposé d'abord : un anniversaire proche de la saison (froid ou neige l'hiver, chaleur l'été), sinon janvier 1985 ou août 2003. */
export function episodeDuMoment(aujourdhui: string): EpisodeCelebre {
  const m = Number(aujourdhui.slice(5, 7));
  const ete = m >= 5 && m <= 9;
  const proches = anniversairesRetro(aujourdhui, 45).map((a) => a.e).filter((e) => EPISODES_PASSE.includes(e) && (ete ? e.type === 'chaleur' : e.type !== 'chaleur'));
  return proches.find((e) => !e.repere) ?? proches[0] ?? EPISODES_PASSE.find((e) => e.id === (ete ? 'chaleur-2003' : 'froid-1985'))!;
}

const virgule = (v: number) => v.toFixed(1).replace('.', ',').replace('-', '−');
const degres = (v: number) => `${virgule(v)}°C`;
const cm = (v: number) => `${Math.round(v)}\u00a0cm`;
/** « 16 janv. 1985 ». */
const court = (iso: string, an = true) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: an ? 'numeric' : undefined, timeZone: 'UTC' }).replace(/^1 /, '1er ');
/** « janvier 1985 ». */
const moisAn = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
/** « lundi 4 ». */
const jourPrevu = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', timeZone: 'UTC' }).replace(/ 1$/, ' 1er');
const dep = (code: string) => DEPARTEMENTS_FR[code] ?? code;

export type Verdict = 'oui' | 'presque' | 'non';
export interface BilanPasse {
  type: 'froid' | 'neige' | 'chaleur';
  annee: string;
  /** Le plus froid (le plus chaud) relevé de l'épisode, et la grande ville la plus enneigée. */
  record: FaitsRetro['record'];
  neige: { nom: string; cm: number; date: string } | null;
  /** Journée la plus marquée de l'épisode : minimales (maximales) moyennes des stations. */
  jour: { date: string; v: number } | null;
  /** Journée prévue la plus marquée : minimales (maximales) moyennes des départements. */
  prevu: JourIndicateur | null;
  /** Écart entre la journée prévue et celle de l'épisode (°C ; positif : moins marquée que le passé). */
  ecart: number | null;
  extremes: Indicateur['extremes'];
  verdict: Verdict;
}

export function bilanPasse(d: DonneesRetro, f: FaitsRetro, i: Indicateur): BilanPasse {
  const type = d.type === 'chaleur' ? 'chaleur' : d.type === 'neige' ? 'neige' : 'froid';
  const chaud = type === 'chaleur';
  const prevu = i.jours.length ? i.jours.reduce((a, b) => (chaud ? (b.tx > a.tx ? b : a) : b.tn < a.tn ? b : a)) : null;
  const ecart = f.jour && prevu ? (chaud ? f.jour.v - prevu.tx : prevu.tn - f.jour.v) : null;
  const neigePrevue = i.extremes?.neige?.cm ?? 0;
  // Neige : la grande ville la plus enneigée face à la neige prévue (le plus fort cumul d'un département) ; sinon, la journée la plus marquée.
  let verdict: Verdict;
  if (type === 'neige' && f.neige?.ville) verdict = neigePrevue >= f.neige.ville.cm ? 'oui' : neigePrevue >= f.neige.ville.cm / 2 && neigePrevue >= 5 ? 'presque' : 'non';
  else verdict = ecart == null ? 'non' : ecart <= 1 ? 'oui' : ecart <= 4 ? 'presque' : 'non';
  // Année du fait cité (le record du réveillon 1978 date du 2 janvier 1979).
  const date = (type === 'neige' && f.neige?.ville?.date) || f.record?.date || f.jour?.date || d.du;
  return { type, annee: date.slice(0, 4), record: f.record, neige: f.neige?.ville ?? null, jour: f.jour, prevu, ecart, extremes: i.extremes ?? null, verdict };
}

/** « −20,8°C à Mouthe en janvier 1985.\nEst-ce possible ces prochains jours ? » */
export function titrePasse(b: BilanPasse, d: DonneesRetro): string {
  const quand = moisAn(b.record?.date ?? d.du);
  // Neige : la température la plus basse aussi, si le titre reste sur deux lignes.
  const neige = b.neige ? `${cm(b.neige.cm)} de neige à ${b.neige.nom}` : '';
  const fait =
    b.type === 'neige' && b.neige
      ? b.record && `${neige} et ${degres(b.record.v)} en ${quand}`.length <= 50 ? `${neige} et ${degres(b.record.v)} en ${quand}` : `${neige} en ${quand}`
      : b.record
        ? `${degres(b.record.v)} à ${b.record.nom} en ${quand}`
        : `${d.type === 'chaleur' ? 'La canicule' : 'Le grand froid'} de ${quand}`;
  // Le fait tient sur une ligne : sinon, l'année seule (« en 1987 »).
  const ligne = fait.length > 42 ? fait.replace(` en ${quand}`, ` en ${b.annee}`) : fait;
  return typographieFr(`${ligne}.\nEst-ce possible ces prochains jours ?`);
}

export function sousPasse(b: BilanPasse): string {
  const p = b.prevu;
  if (!p) return '';
  const chaud = b.type === 'chaleur';
  const valeur = degres(chaud ? p.tx : p.tn);
  const quoi = chaud ? 'maximales' : 'minimales';
  const passe = b.jour ? `${degres(b.jour.v)} le ${court(b.jour.date)}` : '';
  if (b.type === 'neige' && b.neige) {
    const n = b.extremes?.neige;
    if (b.verdict === 'oui' && n) return typographieFr(`Oui : jusqu’à ${cm(n.cm)} de neige prévus en plaine en 10 jours (${dep(n.dep)}), autant qu’à ${b.neige.nom} en ${b.annee}`);
    if (b.verdict === 'presque' && n) return typographieFr(`Pas tout à fait : jusqu’à ${cm(n.cm)} de neige prévus en plaine en 10 jours (${dep(n.dep)}), contre ${cm(b.neige.cm)} à ${b.neige.nom} en ${b.annee}`);
    return typographieFr(n ? `Non : ${cm(n.cm)} au plus prévus en plaine d’ici 10 jours (${dep(n.dep)}), contre ${cm(b.neige.cm)} à ${b.neige.nom} en ${b.annee}` : `Non : pas de neige notable prévue en plaine d’ici 10 jours, contre ${cm(b.neige.cm)} à ${b.neige.nom} en ${b.annee}`);
  }
  if (b.verdict === 'oui') return typographieFr(`Oui : ${quoi} de ${valeur} en moyenne prévues ${jourPrevu(p.d)}, comme les ${passe}`);
  if (b.verdict === 'presque') return typographieFr(`Pas tout à fait : ${quoi} de ${valeur} en moyenne prévues ${jourPrevu(p.d)}, contre ${passe}`);
  return typographieFr(`Non : ${quoi} de ${valeur} en moyenne au ${chaud ? 'plus haut' : 'plus bas'} d’ici 10 jours (${jourPrevu(p.d)}), contre ${passe}`);
}

export function casesPasse(b: BilanPasse): CasesClimat {
  const chaud = b.type === 'chaleur';
  const ton = chaud ? 'chaleur' : 'gel';
  const c: CaseClimat[] = [];
  if (b.type === 'neige' && b.neige) c.push({ nom: `En ${b.annee}`, valeur: cm(b.neige.cm), detail: `${b.neige.nom}, ${court(b.neige.date, false)}`, ton });
  else if (b.record) c.push({ nom: `En ${b.annee}`, valeur: degres(b.record.v), detail: `${b.record.nom}, ${court(b.record.date, false)}`, ton });
  if (b.jour) c.push({ nom: chaud ? 'Maximales en ' + b.annee : 'Minimales en ' + b.annee, valeur: degres(b.jour.v), detail: `en moyenne, ${court(b.jour.date, false)}`, ton });
  const x = b.extremes;
  if (b.type === 'neige') c.push({ nom: 'Neige prévue', valeur: x?.neige ? cm(x.neige.cm) : 'Peu ou pas', detail: x?.neige ? `${dep(x.neige.dep)}, en plaine, 10 jours` : 'en plaine, d’ici 10 jours', ton: 'temperature' });
  else if (x) {
    const e = chaud ? x.tx : x.tn;
    c.push({ nom: chaud ? 'Prévu au plus chaud' : 'Prévu au plus froid', valeur: degres(e.v), detail: `${dep(e.dep)}, ${jourPrevu(e.d)}`, ton: 'temperature' });
  }
  if (b.prevu) c.push({ nom: chaud ? 'Maximales prévues' : 'Minimales prévues', valeur: degres(chaud ? b.prevu.tx : b.prevu.tn), detail: `en moyenne, ${jourPrevu(b.prevu.d)}`, ton: 'temperature' });
  return { annee: c.slice(0, 4), jours: [], records: [] };
}

export function sourcePasse(d: DonneesRetro): string {
  const carte = d.type === 'chaleur' ? 'écart des maximales à la normale' : d.type === 'neige' ? 'neige au sol' : 'écart des minimales à la normale';
  return typographieFr(`Source : Météo-France (réanalyse SIM2, ${carte} ; relevés des stations sous 1 000 m). Prévision : Open-Meteo calée sur les stations de Météo-France${d.type === 'neige' ? ', neige en plaine' : ''}.`);
}

export function textePasse(b: BilanPasse, titre: string): string {
  return typographieFr([titre.replace('\n', ' '), '', `${sousPasse(b)}.`, '', ...casesPasse(b).annee.map((c) => `${c.nom} : ${c.valeur} (${c.detail}).`)].join('\n'));
}
