import { typographieFr } from './affiche-textes';
import { DEPARTEMENTS_FR } from './departements-fr';
import { dateRecord, deLieu, milliers, villeDe, type CasesClimat } from './fiche-climat';
import { calculerManque, caseDuJour, pastilleManque, total, totalNormal, type AnneePluie, type ManquePluie, type PeriodePluie } from './pluie-manque';

/**
 * « Énergie solaire » d'une ville (Actu, Studio Presse) : le rayonnement global mesuré au sol par la station, en kWh par m² à plat, comparé à la moyenne
 * et aux autres années. Le calcul (cumul, moyenne, rang) est celui de pluie-manque.ts.
 */
export type PeriodeSolaire = Exclude<PeriodePluie, 'sept'>;
export const PERIODES_SOLAIRE: { id: PeriodeSolaire; nom: string }[] = [{ id: 'janv', nom: 'Depuis le 1er janvier' }, { id: '12m', nom: '12 derniers mois' }, { id: '3m', nom: '3 derniers mois' }];
/** Mesures en J/cm², une par case de l'année (366, voir caseDuJour). */
export type Rayonnement = Map<number, (number | null)[]>;
export interface Solaire extends ManquePluie {
  periode: PeriodeSolaire;
  /** Première année de la moyenne, qui va jusqu'en 2020. */
  depuis: number;
  /** Jours sans mesure, remplacés par la moyenne de la date. */
  estimes: number;
}
/** J/cm² en kWh/m². */
const KWH = 1 / 360;
const REFERENCE_MIN = 15;
/** Au-delà de 10 % de jours manquants, une année ne compte pas. */
const ESTIMES_MAX = 0.1;
/** Un écart plus grand sur l'année trahit un capteur déréglé (année la plus ensoleillée en France, 2022 : +9 %). */
const ECART_MAX = 0.2;

/** Énergie d'une journée sans nuage, au plus : 80 % de ce qui arrive en haut de l'atmosphère, un peu plus en altitude. En J/cm². */
export function limiteJour(lat: number, alt: number, c: number): number {
  const n = c + 1;
  const phi = (lat * Math.PI) / 180;
  const d = 0.409 * Math.sin((2 * Math.PI * n) / 366 - 1.39);
  const w = Math.acos(Math.max(-1, Math.min(1, -Math.tan(phi) * Math.tan(d))));
  const haut = ((24 * 60) / Math.PI) * 0.082 * (1 + 0.033 * Math.cos((2 * Math.PI * n) / 366)) * (w * Math.sin(phi) * Math.sin(d) + Math.cos(phi) * Math.cos(d) * Math.sin(w));
  return haut * 100 * (0.8 + 2e-5 * alt);
}

/** `douteux` : valeurs de la période peu crédibles. Une année qui commence à peine n'est pas proposée. */
export function calculerSolaire(station: { id: string; nom: string; dep: string; alt: number }, lat: number, brut: Rayonnement, periode: PeriodeSolaire, annee: number | null): Solaire | 'douteux' | null {
  const limites = Array.from({ length: 366 }, (_, c) => limiteJour(lat, station.alt, c));
  const net: Rayonnement = new Map([...brut].map(([a, l]) => [a, l.map((v, c) => (v == null || v > limites[c] ? null : v))]));
  const annees = [...net.keys()].sort((a, b) => a - b);
  if (!annees.length) return null;
  const derniere = annees[annees.length - 1];
  const fin = net.get(derniere)!.findLastIndex((v) => v != null);
  /** Moyenne de la date et des sept jours autour, de 1991 à 2020. */
  const parDate = Array.from({ length: 366 }, (_, c) => {
    let [s, n] = [0, 0];
    for (const [a, l] of net) if (a >= 1991 && a <= 2020) for (let d = -7; d <= 7; d++) {
      const v = l[(c + d + 366) % 366];
      if (v != null) [s, n] = [s + v, n + 1];
    }
    return n ? s / n : null;
  });
  const vide = (a: number, c: number) => c === 59 && !((a % 4 === 0 && a % 100 !== 0) || a % 400 === 0);
  const jours = new Map<number, AnneePluie>();
  for (const [a, l] of net) {
    const jusqua = a === derniere ? fin : 365;
    const trous = l.filter((v, c) => v == null && c <= jusqua && !vide(a, c)).length;
    const combler = trous <= ESTIMES_MAX * (jusqua + 1);
    jours.set(a, l.map((v, c) => {
      const x = v ?? (combler && c <= jusqua && !vide(a, c) ? parDate[c] : null);
      return x == null ? null : x * KWH * 10;
    }));
  }
  const lire = (a: number | null) => calculerManque(station, jours, periode, a, REFERENCE_MIN);
  let m = lire(annee);
  const enCours = periode === 'janv' ? lire(null) : null;
  const tropTot = enCours?.enCours && enCours.cumul.length < 32 ? enCours.annee : null;
  if (m && tropTot != null && m.annee === tropTot) m = lire(tropTot - 1);
  // Sans rang : trop de jours manquent, le total serait faux. L'année en cours laisse alors la place à la précédente.
  if (!m?.rang) return annee == null && periode === 'janv' ? calculerSolaire(station, lat, brut, periode, derniere - 1) : null;
  if (Math.abs(total(m) / totalNormal(m) - 1) > (m.cumul.length > 180 ? ECART_MAX : 2 * ECART_MAX)) return 'douteux';
  let estimes = 0;
  for (let c = caseDuJour(m.du); c <= caseDuJour(m.au); c++) if (net.get(Math.floor(c / 366))?.[c % 366] == null && !vide(Math.floor(c / 366), c % 366)) estimes++;
  const pleine = (a: number) => (jours.get(a)?.filter((v) => v == null).length ?? 366) <= 12;
  return { ...m, periode, annees: m.annees.filter((a) => a !== tropTot && (a === derniere || pleine(a))), depuis: annees.find((a) => a >= 1991 && pleine(a)) ?? 1991, estimes };
}

const kwh = (v: number) => `${milliers(v)}\u00a0kWh`;
const kwhJour = (v: number) => `${v.toFixed(1).replace('.', ',')}\u00a0kWh`;
export const ecartPourCent = (v: number, normale: number) => Math.round((v / Math.max(0.1, normale) - 1) * 100);
export const signe = (p: number) => `${p > 0 ? '+' : p < 0 ? '−' : ''}${Math.abs(p)} %`;
export const ecartSolaire = (s: Solaire) => ecartPourCent(total(s), totalNormal(s));
export const sensSolaire = (s: Solaire): 'plus' | 'moins' | 'proche' => (Math.abs(ecartSolaire(s)) < 2 ? 'proche' : ecartSolaire(s) > 0 ? 'plus' : 'moins');

export const pastilleSolaire = (s: Solaire) => (s.annee != null && !s.enCours ? `ANNÉE ${s.annee}` : pastilleManque(s));
export const titreSolaire = (s: Solaire) =>
  typographieFr(`${villeDe(s)} :\n${sensSolaire(s) === 'proche' ? 'énergie solaire dans la moyenne' : `${Math.abs(ecartSolaire(s))} % d’énergie solaire en ${sensSolaire(s)}`}`);
const quand = (s: Solaire) => (s.periode === '3m' ? 'En trois mois' : s.periode === '12m' ? 'En douze mois' : s.enCours ? 'Depuis le 1er janvier' : `En ${s.annee}`);
export const sousTitreSolaire = (s: Solaire) => typographieFr(`${quand(s)} : ${kwh(total(s))} par m² au lieu de ${milliers(totalNormal(s))}`);
/** Assez de jours estimés pour changer un rang : le classement est donné comme une estimation. */
const estime = (s: Solaire) => s.estimes >= 5;
const nomAnnee = (s: Solaire, r: { nom: string; mm: number }) => (estime(s) && r.mm === total(s) ? `${r.nom} (estimation)` : r.nom);
const manquants = (s: Solaire) => (s.estimes ? ` ${s.estimes} jour${s.estimes > 1 ? 's' : ''} sans mesure, remplacé${s.estimes > 1 ? 's' : ''} par la moyenne.` : '');
export const sourceSolaire = (s: Solaire) =>
  typographieFr(`Source : Météo-France, station ${deLieu(s.nom)} (${milliers(s.alt)} m${DEPARTEMENTS_FR[s.dep] && s.dep !== '75' ? `, ${DEPARTEMENTS_FR[s.dep]}` : ''}), relevés jusqu’au ${dateRecord(s.au)}. Énergie reçue sur un sol plat. Moyenne ${s.depuis}-2020.${manquants(s)}`);

export function casesSolaire(s: Solaire): CasesClimat {
  const { secs, mouilles, total: n } = s.rang!;
  const bas = secs < mouilles;
  const r = bas ? secs : mouilles;
  const ton = ecartSolaire(s) < 0 ? 'vent' : 'soleil';
  return {
    annee: [
      { nom: 'Énergie reçue', valeur: kwh(total(s)), detail: 'par m² de sol', ton: 'soleil' },
      { nom: 'Écart', valeur: signe(ecartSolaire(s)), detail: 'avec la moyenne', ton },
      { nom: 'Classement', valeur: r > n / 4 ? `${mouilles}e sur ${n}` : `${r === 1 ? 'La' : `${r}e`} plus ${bas ? 'faible' : 'forte'}`, detail: estime(s) ? `sur ${n} ans (estimation)` : `en ${n} ans de mesures`, ton },
      { nom: 'Meilleure journée', valeur: kwhJour(s.forte!.mm), detail: `par m², ${dateRecord(s.forte!.jour).replace(/ \d{4}$/, '')}`, ton: 'chaleur' },
    ],
    jours: [],
    records: [
      { nom: 'La plus faible', valeur: kwh(s.sec.mm), detail: nomAnnee(s, s.sec), ton: 'vent' },
      ...(s.avant ? [{ nom: 'Un an plus tôt', valeur: kwh(s.avant.mm), detail: s.avant.nom, ton: 'pluie' as const }] : []),
      { nom: 'La plus forte', valeur: kwh(s.mouille.mm), detail: nomAnnee(s, s.mouille), ton: 'soleil' },
    ],
  };
}

/** Texte prêt à publier. */
export function texteSolaire(s: Solaire): string {
  // Un mois à peine entamé ne se juge pas.
  const mois = s.mois.filter((m) => m.normale >= 15).map((m) => ({ ...m, p: ecartPourCent(m.mm, m.normale) })).sort((a, b) => b.p - a.p);
  const [haut, bas] = [mois[0], mois[mois.length - 1]];
  return typographieFr(
    [
      titreSolaire(s).replace('\n', ' '),
      `${quand(s)}, chaque mètre carré de sol a reçu ${kwh(total(s))} d’énergie solaire à la station ${deLieu(s.nom)}, au lieu de ${kwh(totalNormal(s))} en moyenne (${signe(ecartSolaire(s))}).`,
      `Aux mêmes dates, en ${s.rang!.total} ans de mesures, l’énergie la plus faible est de ${kwh(s.sec.mm)} (${nomAnnee(s, s.sec)}) et la plus forte de ${kwh(s.mouille.mm)} (${nomAnnee(s, s.mouille)}).`,
      mois.length > 1 && `Mois le plus favorable par rapport à la moyenne : ${haut.mois} (${signe(haut.p)}). Le moins favorable : ${bas.mois} (${signe(bas.p)}).`,
      `Meilleure journée : le ${dateRecord(s.forte!.jour)}, avec ${kwhJour(s.forte!.mm)} par m². Un panneau solaire transforme environ un cinquième de cette énergie en électricité.`,
      `Source : Météo-France, relevés jusqu’au ${dateRecord(s.au)}, moyenne ${s.depuis}-2020.${manquants(s)}`,
    ].filter(Boolean).join('\n'),
  );
}
