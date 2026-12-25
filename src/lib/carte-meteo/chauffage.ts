import { typographieFr } from './affiche-textes';
import { DEPARTEMENTS_FR } from './departements-fr';
import { dateRecord, degres, deLieu, milliers, villeDe, type CasesClimat } from './fiche-climat';
import { calculerManque, pastilleManque, total, totalNormal, type AnneePluie, type ManquePluie } from './pluie-manque';

/**
 * « Chauffage et climatisation » d'une ville (Actu, Studio Presse) : les degrés-jours unifiés, dits simplement. Chaque jour, on compte les degrés qui
 * manquent à la température moyenne pour atteindre 18°C (chauffage), ou ceux qui dépassent 21°C (climatisation). Ils s'additionnent comme la pluie :
 * le calcul (cumul, normale 1991-2020, rang) est celui de pluie-manque.ts.
 */
export type ModeEnergie = 'chauffage' | 'climatisation';
export const MODES_ENERGIE: { id: ModeEnergie; nom: string; seuil: number }[] = [{ id: 'chauffage', nom: '🔥 Chauffage', seuil: 18 }, { id: 'climatisation', nom: '❄️ Climatisation', seuil: 21 }];
const SEUIL = { chauffage: 180, climatisation: 210 } as const;
/** Au-dessous de ce total normal, un pourcentage ne veut plus rien dire. */
const NORMALE_MIN = 5;

export interface Energie extends ManquePluie { mode: ModeEnergie }
type Serie = Map<number, (number | null)[]>;

/** Degrés de chaque jour, en dixièmes ; il faut la minimale et la maximale. */
export function degresDuJour(mode: ModeEnergie, tn: Serie, tx: Serie): Map<number, AnneePluie> {
  return new Map([...tx].filter(([a]) => tn.has(a)).map(([a, l]) => [a, l.map((x, c) => {
    const n = tn.get(a)![c];
    if (x == null || n == null) return null;
    return Math.max(0, mode === 'chauffage' ? SEUIL.chauffage - (x + n) / 2 : (x + n) / 2 - SEUIL.climatisation);
  })]));
}

/** `rare` : la chaleur est trop rare ici pour parler de climatisation. Une saison qui commence à peine n'est pas proposée : la précédente la remplace. */
export function calculerEnergie(station: { id: string; nom: string; dep: string; alt: number }, mode: ModeEnergie, tn: Serie, tx: Serie, annee: number | null): Energie | 'rare' | null {
  const jours = degresDuJour(mode, tn, tx);
  const periode = mode === 'chauffage' ? 'sept' : 'janv';
  let m = calculerManque(station, jours, periode, annee);
  const enCours = m?.enCours ? m : calculerManque(station, jours, periode, null);
  const tropTot = enCours?.enCours && enCours.cumul.length < (mode === 'chauffage' ? 45 : 166) ? enCours.annee! : null;
  if (m && tropTot != null && m.annee === tropTot) m = calculerManque(station, jours, periode, tropTot - 1);
  if (m) m.annees = m.annees.filter((a) => a !== tropTot);
  return m && (totalNormal(m) < NORMALE_MIN ? 'rare' : { ...m, mode });
}

export const seuilDe = (e: { mode: ModeEnergie }) => SEUIL[e.mode] / 10;
/** Écart à la normale en %, d'après les totaux. */
export const ecartEnergie = (e: Energie, v = total(e)) => Math.round((v / totalNormal(e) - 1) * 100);
/** « −18 % » ; « × 3,2 » quand le besoin a plus que doublé. */
export function ecartTexte(e: Energie, v = total(e)): string {
  const p = ecartEnergie(e, v);
  if (p > 100) return `× ${(v / totalNormal(e)).toFixed(1).replace('.', ',').replace(',0', '')}`;
  return `${p > 0 ? '+' : p < 0 ? '−' : ''}${Math.abs(p)} %`;
}
export const sensEnergie = (e: Energie): 'moins' | 'plus' | 'proche' => (Math.abs(ecartEnergie(e)) < 5 ? 'proche' : ecartEnergie(e) < 0 ? 'moins' : 'plus');
/** Température moyenne du jour le plus froid, ou le plus chaud. */
const jourFort = (e: Energie) => e.forte && { jour: e.forte.jour, t: e.mode === 'chauffage' ? 18 - e.forte.mm : 21 + e.forte.mm };
const deg = (v: number) => `${milliers(v)}°`;

export const pastilleEnergie = (e: Energie) => (e.annee != null && !e.enCours && e.mode === 'climatisation' ? `ANNÉE ${e.annee}` : pastilleManque(e));
export function titreEnergie(e: Energie): string {
  const sens = sensEnergie(e);
  const p = ecartEnergie(e);
  return typographieFr(`${villeDe(e)} :\n${sens === 'proche' ? `${e.mode} proche de la normale` : p > 100 ? `${e.mode === 'chauffage' ? 'chauffage' : 'clim'} ${ecartTexte(e).replace('× ', '')} fois la normale` : `${Math.abs(p)} % de ${e.mode} en ${sens}`}`);
}
const saison = (e: Energie) => (e.enCours ? `Depuis le ${e.mode === 'chauffage' ? '1er septembre' : '1er janvier'}` : e.mode === 'chauffage' ? `De septembre ${e.du.slice(0, 4)} à août ${e.au.slice(0, 4)}` : `En ${e.annee}`);
export const sousTitreEnergie = (e: Energie) => typographieFr(`${saison(e)}, besoin estimé d’après la température`);
export const sourceEnergie = (e: Energie) =>
  typographieFr(`Source : Météo-France, station ${deLieu(e.nom)} (${milliers(e.alt)} m${DEPARTEMENTS_FR[e.dep] && e.dep !== '75' ? `, ${DEPARTEMENTS_FR[e.dep]}` : ''}), relevés jusqu’au ${dateRecord(e.au)}. Degrés-jours : ${e.mode === 'chauffage' ? 'degrés sous 18°C' : 'degrés au-dessus de 21°C'} de moyenne, additionnés chaque jour. Normale 1991-2020.`);

/** « 3e plus faible » ; au milieu du classement, « 52e sur 100 ». */
function rangEnergie(e: Energie): string {
  const { secs, mouilles, total: n } = e.rang!;
  const bas = secs <= mouilles;
  const r = bas ? secs : mouilles;
  if (r > n / 4) return `${mouilles}${mouilles === 1 ? 'er' : 'e'} sur ${n}`;
  return `${r === 1 ? 'Le' : `${r}e`} plus ${bas ? 'faible' : 'fort'}`;
}
export function casesEnergie(e: Energie): CasesClimat {
  const fort = jourFort(e);
  const ton = sensEnergie(e) === 'moins' ? 'gel' : 'chaleur';
  return {
    annee: [
      { nom: `Besoin de ${e.mode === 'chauffage' ? 'chauffage' : 'clim'}`, valeur: ecartTexte(e), detail: ecartEnergie(e) > 100 ? 'la normale' : 'par rapport à la normale', ton },
      e.rang ? { nom: 'Classement', valeur: rangEnergie(e), detail: `en ${e.rang.total} ans de mesures`, ton } : { nom: 'Mesures', valeur: `${e.trous} jours`, detail: 'manquent : pas de rang', ton: 'vent' },
      { nom: e.mode === 'chauffage' ? 'Jours de chauffage' : 'Jours de clim', valeur: String(e.jours.pluie), detail: `au lieu de ${Math.round(e.jours.normale)}`, ton: 'soleil' },
      fort ? { nom: `Jour le plus ${e.mode === 'chauffage' ? 'froid' : 'chaud'}`, valeur: degres(fort.t), detail: `de moyenne, ${dateRecord(fort.jour).replace(/ \d{4}$/, '')}`, ton: e.mode === 'chauffage' ? 'gel' : 'chaleur' } : { nom: 'Jour le plus chaud', valeur: 'Aucun', detail: 'au-dessus de 21°C', ton: 'vent' },
    ],
    jours: [],
    records: [
      { nom: 'Le plus faible', valeur: ecartTexte(e, e.sec.mm), detail: e.sec.nom, ton: 'gel' },
      ...(e.avant ? [{ nom: 'Un an plus tôt', valeur: ecartTexte(e, e.avant.mm), detail: e.avant.nom, ton: 'vent' as const }] : []),
      { nom: 'Le plus fort', valeur: ecartTexte(e, e.mouille.mm), detail: e.mouille.nom, ton: 'chaleur' },
    ],
  };
}

/** Texte prêt à publier. */
export function texteEnergie(e: Energie): string {
  const fort = jourFort(e);
  const pc = (v: number) => (ecartEnergie(e, v) > 100 ? `${ecartTexte(e, v).replace('× ', '')} fois la normale` : ecartTexte(e, v));
  return typographieFr(
    [
      titreEnergie(e).replace('\n', ' '),
      `${saison(e)}, le besoin de ${e.mode} estimé d’après la température est ${sensEnergie(e) === 'proche' ? `proche de la normale (${pc(total(e))})` : ecartEnergie(e) > 100 ? `de ${pc(total(e))}` : `${ecartEnergie(e) < 0 ? 'inférieur' : 'supérieur'} de ${Math.abs(ecartEnergie(e))} % à la normale`} à la station ${deLieu(e.nom)}.`,
      e.rang && `Aux mêmes dates, sur ${e.rang.total} ans de mesures, le besoin le plus faible date de ${e.sec.nom} (${pc(e.sec.mm)}) et le plus fort de ${e.mouille.nom} (${pc(e.mouille.mm)}).`,
      `${e.jours.pluie} jour${e.jours.pluie > 1 ? 's' : ''} ${e.mode === 'chauffage' ? 'à chauffer' : 'assez chauds pour climatiser'}, au lieu de ${Math.round(e.jours.normale)} en moyenne.${fort ? ` Jour le plus ${e.mode === 'chauffage' ? 'froid' : 'chaud'} : le ${dateRecord(fort.jour)}, avec ${degres(fort.t)} de moyenne.` : ''}`,
      `Le calcul additionne chaque jour les degrés ${e.mode === 'chauffage' ? 'qui manquent pour atteindre 18°C' : 'au-dessus de 21°C'} : ${deg(total(e))} au total, au lieu de ${deg(totalNormal(e))}. La consommation réelle dépend aussi du logement et des habitudes.`,
      `Source : Météo-France, relevés jusqu’au ${dateRecord(e.au)}, normale 1991-2020.`,
    ].filter(Boolean).join('\n'),
  );
}
