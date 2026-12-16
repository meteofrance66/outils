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

/** Nom complet d'un modèle, avec son fournisseur quand le nom ne le dit pas déjà. */
export function nomCompletModele(id: ModeleMeteo): string {
  const m = infoModeleVideo(id);
  if (id === 'moyenne') return 'Moyenne des modèles';
  return id === 'harmonie' || id === 'harmonie2km' || id === 'wrf' ? m.libelle : `${m.libelle} (${m.fournisseur})`;
}
