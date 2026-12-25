import type { ReleveTemperature } from './obs-temperature';
import { aLieu, faitsTemperature, nombre, type Propositions } from './affiche-textes';
import { DEPARTEMENTS_FR } from './departements-fr';
import { nomPropre } from './noms-stations';

/**
 * Carte d'un jour passé (Actu, Studio Presse) : maximales, minimales, pluie ou soleil de n'importe quel jour, d'après les relevés quotidiens des
 * stations Météo-France. Partagé par le serveur (jour-passe-serveur.ts) et l'affiche.
 */
export type MesurePasse = 'tx' | 'tn' | 'rr' | 'sol';
export const MESURES_PASSE: { id: MesurePasse; nom: string; titre: string }[] = [
  { id: 'tx', nom: 'Maximales', titre: 'Maximales' },
  { id: 'tn', nom: 'Minimales', titre: 'Minimales' },
  { id: 'rr', nom: 'Pluie', titre: 'Pluie' },
  { id: 'sol', nom: 'Soleil', titre: 'Ensoleillement' },
];
export interface JourPasse {
  mesure: MesurePasse;
  /** Jour montré (AAAA-MM-JJ). */
  jour: string;
  /** Premier et dernier jours qui ont assez de stations pour cette mesure. */
  min: string;
  max: string;
  /** Date du jour où la carte est regardée (heure de Paris), pour « il y a 10 ans ». */
  aujourdhui: string;
}

/** Le même jour, `n` années plus tôt (ou plus tard, négatif) ; le 29 février devient le 28. */
export function memeJour(iso: string, n: number): string {
  const a = Number(iso.slice(0, 4)) - n;
  const bissextile = (a % 4 === 0 && a % 100 !== 0) || a % 400 === 0;
  return `${a}${iso.slice(4) === '-02-29' && !bissextile ? '-02-28' : iso.slice(4)}`;
}
/** Jour existant demandé, ramené dans les bornes ; « auto » : le même jour il y a dix ans. */
export function jourDemande(demande: string, min: string, max: string, aujourdhui: string): string {
  const t = /^\d{4}-\d{2}-\d{2}$/.test(demande) ? Date.parse(`${demande}T12:00:00Z`) : NaN;
  const jour = Number.isNaN(t) ? memeJour(aujourdhui, 10) : new Date(t).toISOString().slice(0, 10);
  return jour < min ? min : jour > max ? max : jour;
}

const enClair = (iso: string, options: Intl.DateTimeFormatOptions) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('fr-FR', { ...options, timeZone: 'UTC' }).replace(/(^|\s)1 /, '$11er ');
/** « 9 janvier 1985 ». */
export const datePassee = (iso: string) => enClair(iso, { day: 'numeric', month: 'long', year: 'numeric' });
/** « mercredi 9 janvier 1985 ». */
export const datePasseeLongue = (iso: string) => enClair(iso, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

/** « Il y a 10 ans, jour pour jour », ou vide pour une autre date. */
export function anniversaire(p: JourPasse): string {
  const n = Number(p.aujourdhui.slice(0, 4)) - Number(p.jour.slice(0, 4));
  return n > 0 && p.jour.slice(5) === p.aujourdhui.slice(5) ? `Il y a ${n} an${n > 1 ? 's' : ''}, jour pour jour` : '';
}

export function pastillePasse(p: JourPasse): [string, string] {
  const date = enClair(p.jour, { day: 'numeric', month: 'short' }).toUpperCase().replace('1ER ', '1er ');
  return [`${date} ${p.jour.slice(0, 4)}`, anniversaire(p) ? anniversaire(p).split(',')[0].toUpperCase() : 'CE JOUR-LÀ'];
}

export const legendePasse = (p: JourPasse) => `${p.mesure === 'rr' ? 'mm' : p.mesure === 'sol' ? 'h' : '°C'}, ${datePasseeLongue(p.jour)}`;

export function propositionsPasse(p: JourPasse, stations: ReleveTemperature[], altMax: number, lieu: string, avecDep: boolean): Propositions | null {
  const f = faitsTemperature(stations, altMax);
  if (!f) return null;
  const { base, froid, chaud } = f;
  const ou = (r: ReleveTemperature) => {
    const dep = DEPARTEMENTS_FR[r.dep];
    return aLieu(`${nomPropre(r.nom)}${avecDep && dep ? ` (${dep})` : ''}`);
  };
  const date = datePassee(p.jour);
  const anniv = anniversaire(p);
  const zone = lieu === 'en France' ? '' : ` ${lieu}`;
  const quoi = MESURES_PASSE.find((m) => m.id === p.mesure)!.titre;
  const entete = `${quoi} du ${date}${zone}`;
  const stationsDe = (n: number) => `${n} station${n > 1 ? 's' : ''} sur ${base.length}`;
  let lignes: string[];
  /** Titre court, sans la date, qui passe dans le sous-titre. */
  let court: string;
  let faits: string;
  if (p.mesure === 'rr') {
    const sec = chaud.v < 1;
    const seuil = [100, 50, 20, 10, 1].find((s) => base.filter((x) => x.v >= s).length >= Math.max(3, base.length * 0.02)) ?? 1;
    const n = base.filter((x) => x.v >= seuil).length;
    lignes = [sec ? '[Temps sec] partout' : `Le plus arrosé : [${nombre(chaud.v)} mm] ${ou(chaud)}`];
    court = sec ? `[Temps sec] ${lieu}` : `Jusqu’à [${nombre(chaud.v)} mm] de pluie ${ou(chaud)}`;
    faits = sec ? `Pas plus de ${nombre(chaud.v)} mm en 24 heures` : `${stationsDe(n)} ${n > 1 ? 'ont' : 'a'} reçu ${seuil} mm ou plus en 24 heures`;
  } else if (p.mesure === 'sol') {
    const moyenne = base.reduce((a, s) => a + s.v, 0) / base.length;
    const gris = base.filter((s) => s.v === 0).length;
    lignes = [chaud.v ? `Le plus ensoleillé : [${nombre(chaud.v)} h] ${ou(chaud)}` : '[Aucun soleil] ce jour-là'];
    court = chaud.v ? `Jusqu’à [${nombre(chaud.v)} h] de soleil ${ou(chaud)}` : `[Aucun soleil] ${lieu}`;
    faits = `En moyenne ${nombre(moyenne)} h de soleil${gris ? ` ; pas un rayon dans ${stationsDe(gris)}` : ''}`;
  } else {
    lignes = [`Le plus ${froid.v < 10 ? 'froid' : 'frais'} : [${nombre(froid.v)}°C] ${ou(froid)}`, `Le plus ${chaud.v >= 25 ? 'chaud' : 'doux'} : [${nombre(chaud.v)}°C] ${ou(chaud)}`];
    // La valeur la plus marquante : le froid pour les minimales et les jours de gel, la chaleur sinon.
    const extreme = p.mesure === 'tn' ? (froid.v > 20 ? chaud : froid) : f.sousZero.length > base.length / 2 ? froid : chaud;
    court = `Jusqu’à [${nombre(extreme.v)}°C] ${ou(extreme)}`;
    const n = f.sousZero.length;
    faits = p.mesure === 'tx' ? (n ? `${n} station${n > 1 ? 's' : ''} sous 0°C toute la journée` : '') : f.zeroOuMoins.length ? `Gel dans ${f.zeroOuMoins.length} station${f.zeroOuMoins.length > 1 ? 's' : ''}` : 'Pas de gel';
  }
  const joindre = (...x: string[]) => x.filter(Boolean).join(' · ');
  const observees = { titre: [entete, ...lignes].join('\n'), sous: joindre(anniv, faits) };
  const autre = { titre: court, sous: joindre(anniv || `Le ${date}`, anniv ? date : '', faits) };
  return { observees, presse: autre, reseaux: autre, institutionnel: { titre: entete.replace(date, `[${date}]`), sous: joindre(...lignes.map((l) => l.replace(/[[\]]/g, ''))) }, choix: 'observees', raison: 'la mesure et la date, puis les extrêmes et leurs lieux' };
}
