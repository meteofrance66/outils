import { aLieu, nombre, type Propositions } from './affiche-textes';
import { DEPARTEMENTS_FR } from './departements-fr';
import { nomPropre } from './noms-stations';
import { NATURE, PORTEE, RANG, type RecordPresse } from './studio-presse';

/**
 * « Maxi du jour » et « Maxi d'hier », option « Seulement les records » : les bulles et les valeurs ne montrent que les stations qui ont
 * battu un record de chaleur (ou de douceur) dans la journée. Mêmes records que les sujets du Studio Presse.
 */
export type ChoixRecords = 'tous' | 'mois';
export const CHOIX_RECORDS: [ChoixRecords, string][] = [['tous', 'Tous les records'], ['mois', 'Records du mois et absolus']];
/** Nombres de records proposés ; 0 : tous ceux qui ont la place. */
export const NB_RECORDS = [5, 10, 15, 20, 30, 0];
/** Records en grande bulle, avec l'ancien record, assez loin les uns des autres ; les suivants sont écrits près de leur station. */
export const RECORDS_EN_BULLE = 5;
/** Au-delà de 10 records : nombre de stations nommées, les suivantes n'ont que leur valeur. */
export const RECORDS_NOMMES = 8;

/** Records de la journée, du plus marquant au moins marquant : la portée la plus forte, puis la marge sur l'ancien record. */
export function trierRecords(records: RecordPresse[], choix: ChoixRecords): RecordPresse[] {
  return records
    .filter((r) => r.famille === 'heat' && (choix === 'tous' || r.portee === 'monthly' || r.portee === 'absolute'))
    .sort((a, b) => RANG.indexOf(a.portee) - RANG.indexOf(b.portee) || b.valeur - b.avant - (a.valeur - a.avant));
}

const plusHaut = (l: RecordPresse[]) => l.reduce((m, r) => (r.valeur > m.valeur ? r : m));

/** Ordre d'affichage : la valeur la plus haute, citée dans le titre, puis les plus marquants. */
export function recordsAMontrer(tries: RecordPresse[]): RecordPresse[] {
  if (!tries.length) return [];
  const haut = plusHaut(tries);
  return [haut, ...tries.filter((r) => r !== haut)];
}

/** « avant : 24,5°C en 1994 ». */
export const ancienRecord = (r: RecordPresse) => `avant : ${nombre(r.avant)}°C en ${r.le.slice(0, 4)}`;

/** Titre : le nombre de records, combien sont du mois ou absolus, puis la valeur la plus haute et son lieu. */
export function propositionsRecords(tries: RecordPresse[], date: string, montres: number, lieu: string, avecDep: boolean, provisoire: boolean): Propositions {
  const nature = NATURE('heat', Number(date.slice(5, 7)));
  const ou = lieu === 'en France' ? '' : ` ${lieu}`;
  const n = tries.length;
  const fins = provisoire ? 'valeurs provisoires' : 'valeurs mesurées';
  let p = { titre: `Aucun record de ${nature} battu${ou || ' en France'}`, sous: `Records de la journée, ${fins}` };
  if (n) {
    const portee = tries[0].portee;
    const forts = tries.filter((r) => r.portee === portee).length;
    const haut = plusHaut(tries);
    const dep = avecDep && DEPARTEMENTS_FR[haut.dep] ? ` (${DEPARTEMENTS_FR[haut.dep]})` : '';
    const pour = `${portee === 'absolute' && forts > 1 ? 'absolus' : PORTEE(portee, date)}`;
    const mot = `record${n > 1 ? 's' : ''} de ${nature}`;
    p = {
      titre: [
        forts === n ? `${n} ${mot} ${pour}${ou}` : `${n} ${mot} battus${ou}`,
        ...(forts === n ? [] : [`Dont [${forts}] ${pour}`]),
        `${n > 1 ? 'Valeur la plus haute' : 'Température mesurée'} : [${nombre(haut.valeur)}°C] ${aLieu(`${nomPropre(haut.nom)}${dep}`)}`,
      ].join('\n'),
      sous: montres > 0 && montres < n ? `Sur la carte : ${montres} des ${n} records, ${fins}` : `Records de la journée, ${fins}`,
    };
  }
  return { observees: p, presse: p, reseaux: p, institutionnel: p, choix: 'observees', raison: 'le nombre de records de la journée, puis la valeur la plus haute' };
}
