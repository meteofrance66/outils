import { MODELES, type ModeleMeteo } from './previsions-modeles';

/** Choix des modèles des vidéos de la page Actu : toute la liste du site, avec la raison écrite quand l'un n'est pas utilisable. */

export const infoModeleVideo = (id: ModeleMeteo) => MODELES.find((m) => m.id === id)!;

/** Pourquoi ce modèle ne couvre pas ces départements (fin de phrase après son nom), ou null s'il les couvre. */
export function horsZone(id: ModeleMeteo, deps: string[]): string | null {
  const publies = infoModeleVideo(id).departements;
  if (!publies) return null;
  const hors = deps.filter((d) => !publies.includes(d));
  if (!hors.length) return null;
  if (publies.length === 1 && publies[0] === '66') return 'n’est publié que pour les Pyrénées-Orientales';
  if (hors.every((d) => d === '2A' || d === '2B')) return 'ne couvre pas la Corse';
  return `ne couvre pas en entier ${hors.length > 1 ? 'les départements' : 'le département'} ${hors.join(', ')}`;
}

const paris = (ms: number, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', ...o }).format(ms);
const heureUtc = (ms: number) => `${new Date(ms).getUTCHours()} h UTC`;

/**
 * Passage (run) d'un modèle, d'après le « runTime » des prévisions (« 2026-12-16T12:00:00Z|2026-12-16T16:36:07Z » : heure du passage,
 * puis mise en ligne des données) : « mercredi 16 décembre, 12 h UTC (13 h à Paris), mis en ligne à 17 h 36 » ; en bref (`court`) :
 * « mer. 16/12, 12 h UTC ». Null si la date est illisible.
 */
export function texteRun(runTime: string | undefined, court = false): string | null {
  const [passage, publie] = (runTime ?? '').split('|');
  const ms = Date.parse(passage);
  if (!Number.isFinite(ms)) return null;
  if (court) return `${paris(ms, { weekday: 'short', day: 'numeric', month: 'numeric' })}, ${heureUtc(ms)}`;
  const jour = paris(ms, { weekday: 'long', day: 'numeric', month: 'long' });
  const texte = `${jour}, ${heureUtc(ms)} (${Number(paris(ms, { hour: 'numeric', hourCycle: 'h23' }).replace(/\D/g, ''))} h à Paris)`;
  const enLigne = Date.parse(publie);
  if (!Number.isFinite(enLigne)) return texte;
  const heure = paris(enLigne, { hour: 'numeric', minute: '2-digit', hourCycle: 'h23' }).replace(':', ' h ');
  const memeJour = paris(enLigne, { dateStyle: 'short' }) === paris(ms, { dateStyle: 'short' });
  return `${texte}, mis en ligne ${memeJour ? '' : `${paris(enLigne, { weekday: 'long' })} `}à ${heure}`;
}

/** Nom complet d'un modèle, avec son fournisseur quand le nom ne le dit pas déjà. */
export function nomCompletModele(id: ModeleMeteo): string {
  const m = infoModeleVideo(id);
  if (id === 'moyenne') return 'Moyenne des modèles';
  return id === 'harmonie' || id === 'harmonie2km' || id === 'wrf' ? m.libelle : `${m.libelle} (${m.fournisseur})`;
}
