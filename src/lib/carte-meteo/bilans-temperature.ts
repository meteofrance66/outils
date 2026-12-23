import type { ModeTemperature, ReleveTemperature } from './obs-temperature';
import { aLieu, faitsTemperature, nombre, type Propositions } from './affiche-textes';
import { DEPARTEMENTS_FR } from './departements-fr';
import { nomPropre } from './noms-stations';

/**
 * Affiches de température sur une longue période (Actu) : extrêmes relevés dans un mois (« mois »), et records de climatologie de chaque
 * station pour un mois (« record-mois ») ou pour un jour du calendrier (« record-jour »). Partagé par le serveur et l'affiche.
 */
export type TypeBilan = 'mois' | 'record-mois' | 'record-jour';
export const TYPES_BILAN: TypeBilan[] = ['mois', 'record-mois', 'record-jour'];

export interface BilanTemperature {
  type: TypeBilan;
  /** Période demandée : AAAA-MM (mois), MM (record du mois) ou MM-JJ (record du jour). */
  periode: string;
  /** Premier et dernier jours couverts (mois) ; mois encore en cours. */
  du?: string;
  au?: string;
  enCours?: boolean;
}

export const MOIS_FR = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const nomMois = (mm: string) => MOIS_FR[Number(mm) - 1];
const quantieme = (j: string) => (Number(j) === 1 ? '1er' : String(Number(j)));
const de = (mot: string) => `${/^[aeiouh]/.test(mot) ? 'd’' : 'de '}${mot}`;
const capitale = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** « 23 décembre » pour « 12-23 ». */
export const jourEtMois = (mmjj: string) => `${quantieme(mmjj.slice(3))} ${nomMois(mmjj.slice(0, 2))}`;
/** « 14 déc. 2019 » pour « 2019-12-14 ». */
export const dateBreve = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).replace(/^1 /, '1er ');

/** Premier mois complet ou presque de l'archive des relevés. */
export const PREMIER_MOIS = '2026-09';
/** Mois proposés, du plus récent au plus ancien, avec leur nom. */
export function moisObserves(maintenant: number): { id: string; nom: string }[] {
  const courant = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit' }).format(new Date(maintenant)).slice(0, 7);
  const liste: { id: string; nom: string }[] = [];
  for (let m = PREMIER_MOIS; m <= courant; ) {
    liste.unshift({ id: m, nom: capitale(`${nomMois(m.slice(5))} ${m.slice(0, 4)}`) });
    const [a, n] = m.split('-').map(Number);
    m = n === 12 ? `${a + 1}-01` : `${a}-${String(n + 1).padStart(2, '0')}`;
  }
  return liste;
}

/** Période en toutes lettres : « du 1er au 23 décembre 2026 », « mois de décembre », « 23 décembre ». */
export function periodeEnLettres(b: BilanTemperature): string {
  if (b.type === 'record-mois') return `mois ${de(nomMois(b.periode))}`;
  if (b.type === 'record-jour') return jourEtMois(b.periode);
  const [a, m] = b.periode.split('-');
  const du = b.du!.slice(8);
  const au = b.au!.slice(8);
  const entier = !b.enCours && Number(du) === 1;
  return entier ? `${nomMois(m)} ${a}` : du === au ? `${quantieme(du)} ${nomMois(m)} ${a}` : `du ${quantieme(du)} au ${quantieme(au)} ${nomMois(m)} ${a}`;
}

export function pastilleBilan(b: BilanTemperature): [string, string] {
  if (b.type === 'record-mois') return [nomMois(b.periode).toUpperCase(), 'RECORDS'];
  if (b.type === 'record-jour') return [jourEtMois(b.periode).toUpperCase().replace('1ER', '1er'), 'RECORDS'];
  const [a, m] = b.periode.split('-');
  return [`${nomMois(m).toUpperCase()} ${a}`, b.enCours || Number(b.du!.slice(8)) > 1 ? `DU ${quantieme(b.du!.slice(8))} AU ${Number(b.au!.slice(8))}` : 'MOIS ENTIER'];
}

export const legendeBilan = (b: BilanTemperature) =>
  b.type === 'mois' ? `°C, ${periodeEnLettres(b).replace(/ \d{4}$/, '')}${b.enCours ? ' · données provisoires' : ''}` : `°C, records ${b.type === 'record-mois' ? `du ${periodeEnLettres(b)}` : `d’un ${periodeEnLettres(b)}`}`;

/** Titre (la grandeur, puis la valeur la plus basse et la plus haute avec leur lieu et leur date) et sous-titre. */
export function propositionsBilan(b: BilanTemperature, mode: ModeTemperature, stations: ReleveTemperature[], altMax: number, lieu: string, avecDep: boolean): Propositions | null {
  const f = faitsTemperature(stations, altMax);
  if (!f) return null;
  const quoi = mode === 'maxi' ? 'maximales' : 'minimales';
  const mois = nomMois(b.type === 'mois' ? b.periode.slice(5) : b.periode.slice(0, 2));
  const sujet = b.type === 'mois' ? `Températures ${quoi} ${de(mois)}` : b.type === 'record-mois' ? `Records de ${quoi} en ${mois}` : `Records de ${quoi} un ${jourEtMois(b.periode)}`;
  const ligne = (nom: string, r: ReleveTemperature) => {
    const dep = DEPARTEMENTS_FR[r.dep];
    const ou = aLieu(`${nomPropre(r.nom)}${avecDep && dep ? ` (${dep})` : ''}`);
    return `${nom} : [${nombre(r.v)}°C] ${ou}${r.moment ? `, ${r.moment}` : ''}`;
  };
  const p = {
    titre: [lieu === 'en France' ? sujet : `${sujet} ${lieu}`, ligne('La plus basse', f.froid), ligne('La plus haute', f.chaud)].join('\n'),
    sous:
      b.type === 'mois'
        ? `${mode === 'maxi' ? 'Valeur la plus haute' : 'Valeur la plus basse'} de chaque station, ${periodeEnLettres(b)}`
        : `${mode === 'maxi' ? 'Valeur la plus haute' : 'Valeur la plus basse'} de chaque station depuis le début de ses mesures`,
  };
  return { observees: p, presse: p, reseaux: p, institutionnel: p, choix: 'observees', raison: 'la grandeur, puis les extrêmes avec leur lieu et leur date' };
}
