import { aLieu, nombre, type Propositions } from './affiche-textes';
import { DEPARTEMENTS_FR } from './departements-fr';
import { nomPropre } from './noms-stations';
import { NATURE, PORTEE, RANG, type RecordPresse } from './studio-presse';

/**
 * Maxi et mini du jour ou de la veille, option « Seulement les records » : les bulles et les valeurs ne montrent que les stations qui ont
 * battu un record dans la journée, de chaleur (ou de douceur) sur les maxi, de froid sur les mini. Mêmes records que les sujets du Studio Presse.
 */
export type FamilleCarte = 'heat' | 'cold';
export type ChoixRecords = 'tous' | 'mois';
export const CHOIX_RECORDS: [ChoixRecords, string][] = [['tous', 'Tous les records'], ['mois', 'Records du mois et absolus']];
/** Nombres de records proposés ; 0 : tous ceux qui ont la place. */
export const NB_RECORDS = [5, 10, 15, 20, 30, 0];
/** Records en grande bulle, avec l'ancien record, assez loin les uns des autres ; les suivants sont écrits près de leur station. */
export const RECORDS_EN_BULLE = 5;
/** Au-delà de 10 records : nombre de stations nommées, les suivantes n'ont que leur valeur. */
export const RECORDS_NOMMES = 8;

/** Records de la journée, du plus marquant au moins marquant : la portée la plus forte, puis la marge sur l'ancien record. */
export function trierRecords(records: RecordPresse[], choix: ChoixRecords, famille: FamilleCarte = 'heat'): RecordPresse[] {
  const marge = (r: RecordPresse) => Math.abs(r.valeur - r.avant);
  return records
    .filter((r) => r.famille === famille && (choix === 'tous' || r.portee === 'monthly' || r.portee === 'absolute'))
    .sort((a, b) => RANG.indexOf(a.portee) - RANG.indexOf(b.portee) || marge(b) - marge(a));
}

/** Valeur la plus haute, ou la plus basse pour des records de froid. */
const extreme = (l: RecordPresse[]) => l.reduce((m, r) => ((r.famille === 'cold' ? r.valeur < m.valeur : r.valeur > m.valeur) ? r : m));

/** Ordre d'affichage : la valeur la plus haute (ou la plus basse, pour le froid), citée dans le titre, puis les plus marquants. */
export function recordsAMontrer(tries: RecordPresse[]): RecordPresse[] {
  if (!tries.length) return [];
  const haut = extreme(tries);
  return [haut, ...tries.filter((r) => r !== haut)];
}

/** « avant : 24,5°C en 1994 ». */
export const ancienRecord = (r: RecordPresse) => `avant : ${nombre(r.avant)}°C en ${r.le.slice(0, 4)}`;

/** Titre : le nombre de records pour cette date (un record du mois l'est aussi pour la date), combien sont de tout le mois ou absolus, puis la valeur la plus haute (ou la plus basse) et son lieu. */
export function propositionsRecords(tries: RecordPresse[], date: string, montres: number, lieu: string, avecDep: boolean, provisoire: boolean, famille: FamilleCarte = 'heat'): Propositions {
  const plus = famille === 'cold' ? 'la plus basse' : 'la plus haute';
  const nature = NATURE(famille, Number(date.slice(5, 7)));
  const ou = lieu === 'en France' ? '' : ` ${lieu}`;
  const n = tries.length;
  const fins = provisoire ? 'valeurs provisoires' : 'valeurs mesurées';
  let p = { titre: `Aucun record de ${nature} battu${ou || ' en France'}`, sous: `Records de la journée, ${fins}` };
  if (n) {
    const portee = tries[0].portee;
    const forts = tries.filter((r) => r.portee === portee).length;
    const haut = extreme(tries);
    const dep = avecDep && DEPARTEMENTS_FR[haut.dep] ? ` (${DEPARTEMENTS_FR[haut.dep]})` : '';
    const pour = `${portee === 'absolute' && forts > 1 ? 'absolus' : PORTEE(portee, date)}`;
    const dont = `record${forts > 1 ? 's' : ''} ${portee === 'monthly' ? pour.replace('un mois', 'tout le mois') : portee === 'absolute' ? `absolu${forts > 1 ? 's' : ''}` : pour}`;
    const mot = `record${n > 1 ? 's' : ''} de ${nature}`;
    p = {
      titre: [
        forts === n ? `${n} ${mot} ${pour}${ou}` : `${n} ${mot} ${PORTEE('daily', date).replace(/un (\S+) /, 'un\u00a0$1\u00a0')}${ou}`,
        ...(forts === n ? [] : [`Dont [${forts}] ${dont}`]),
        `${n > 1 ? `Valeur ${plus}` : 'Température mesurée'} : [${nombre(haut.valeur)}°C] ${aLieu(`${nomPropre(haut.nom)}${dep}`)}`,
      ].join('\n'),
      sous: montres > 0 && montres < n ? `Sur la carte : ${montres} des ${n} records, ${fins}` : `Records de la journée, ${fins}`,
    };
  }
  return { observees: p, presse: p, reseaux: p, institutionnel: p, choix: 'observees', raison: `le nombre de records de la journée, puis la valeur ${plus}` };
}
