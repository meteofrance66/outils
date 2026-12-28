import { typographieFr } from './affiche-textes';
import { ajouterJours } from './pluie-totale';

/**
 * Grands départs et retours des vacances scolaires de métropole (la Corse a parfois ses propres dates), d'après le calendrier officiel du ministère :
 * data.education.gouv.fr, jeu « fr-en-calendrier-scolaire ». À compléter une fois par an, quand l'année suivante est publiée.
 */
type Zone = 'A' | 'B' | 'C' | '';
/** `debut` : premier jour sans classe ; `reprise` : jour du retour en classe. Zone vide : toutes. */
const VACANCES: [nom: string, zone: Zone, debut: string, reprise: string][] = [
  ['de Noël', '', '2026-12-19', '2027-01-04'],
  ['d’hiver', 'C', '2027-02-06', '2027-02-22'], ['d’hiver', 'A', '2027-02-13', '2027-03-01'], ['d’hiver', 'B', '2027-02-20', '2027-03-08'],
  ['de printemps', 'C', '2027-04-03', '2027-04-19'], ['de printemps', 'A', '2027-04-10', '2027-04-26'], ['de printemps', 'B', '2027-04-17', '2027-05-03'],
  ['d’été', '', '2027-07-03', '2027-09-02'],
  ['de la Toussaint', '', '2027-10-23', '2027-11-08'],
  ['de Noël', '', '2027-12-18', '2028-01-03'],
  ['d’hiver', 'B', '2028-02-05', '2028-02-21'], ['d’hiver', 'C', '2028-02-12', '2028-02-28'], ['d’hiver', 'A', '2028-02-19', '2028-03-06'],
  ['de printemps', 'B', '2028-04-08', '2028-04-24'], ['de printemps', 'C', '2028-04-15', '2028-05-02'], ['de printemps', 'A', '2028-04-22', '2028-05-09'],
];
/** Au-delà, la prévision n'est plus assez sûre pour parler d'un trajet. */
export const HORIZON = 7;
export interface GrandJour { jour: string; /** « Retours des vacances de Noël ». */ nom: string; /** « départs de la zone B, retours de la zone C » ; vide si tout le monde est concerné. */ zones: string }

const semaine = (j: string) => new Date(`${j}T12:00:00Z`).getUTCDay();
const samediAvant = (j: string) => {
  let d = ajouterJours(j, -1);
  while (semaine(d) !== 6) d = ajouterJours(d, -1);
  return d;
};
/** Ce qui se passe un jour donné ; nul un jour ordinaire. */
export function grandJour(jour: string): GrandJour | null {
  const vus = VACANCES.flatMap(([nom, zone, debut, reprise]) => {
    if (jour >= debut && jour <= ajouterJours(debut, 1)) return [{ nom, zone, sens: 'Départs' }];
    if (jour >= samediAvant(reprise) && jour < reprise) return [{ nom, zone, sens: 'Retours' }];
    return nom === 'd’été' && jour > debut && jour < reprise && [0, 6].includes(semaine(jour)) ? [{ nom, zone, sens: 'Trajets' }] : [];
  });
  if (!vus.length) return null;
  const sens = [...new Set(vus.map((v) => v.sens))].sort();
  return {
    jour, nom: `${sens.length > 1 ? 'Départs et retours' : sens[0]} des vacances ${vus[0].nom}`,
    zones: vus.filter((v) => v.zone).sort((a, b) => a.sens.localeCompare(b.sens)).map((v) => `${v.sens.toLowerCase()} de la zone ${v.zone}`).join(', '),
  };
}
/** Grands jours à venir, à partir de `jour` compris, dans les `n` jours. */
export const grandsJours = (jour: string, n = HORIZON): GrandJour[] => Array.from({ length: n + 1 }, (_, k) => grandJour(ajouterJours(jour, k)) ?? []).flat();

/** Message montré quand aucun grand jour n'est assez proche. */
export function prochainGrandJour(jour: string): string {
  const g = grandsJours(jour, 200)[0];
  if (!g) return 'Le calendrier des prochaines vacances n’est pas encore enregistré.';
  const date = (j: string) => new Date(`${j}T12:00:00Z`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Paris' }).replace(/ 1 /, ' 1er ');
  return typographieFr(`Prochain rendez-vous : ${g.nom[0].toLowerCase()}${g.nom.slice(1)}, ${date(g.jour)}${g.zones ? ` (${g.zones})` : ''}. La prévision s’affichera ici à partir du ${date(ajouterJours(g.jour, -HORIZON))}.`);
}
