import { anniversairesRetro, ZONES_RETRO } from './retro';
import type { Sujet } from './studio-presse';

/** Sujet du jour : un épisode célèbre dont l'anniversaire tombe aujourd'hui ou dans les deux jours (le bouton ouvre la Rétrospective sur lui). */
export function sujetsAnniversaires(jour: string): Sujet[] {
  return anniversairesRetro(jour, 2).filter((a) => !a.enCours).map(({ e, ans, dans }) => ({
    id: `anniv-${e.id}`, note: dans === 0 ? 62 : 48, rubrique: dans === 0 ? 'Il y a… : aujourd’hui' : `Il y a… : ${dans === 1 ? 'demain' : 'dans 2 jours'}`, couleur: '#7c3aed', carte: 'retro' as const,
    titre: `Il y a ${ans} ans : ${e.nom}`,
    texte: `${periodeEnClair(e.du, e.au).replace(/^./, (c) => c.toUpperCase())}, ${ZONES_RETRO.find((z) => z[0] === e.zone)?.[1] ?? e.zone}. La Rétrospective en fait l’affiche et la vidéo jour par jour.`,
  }));
}

/** « du 3 au 17 janvier 1985 », « du 23 décembre 1996 au 17 janvier 1997 ». */
export function periodeEnClair(du: string, au: string): string {
  const f = (iso: string, o: Intl.DateTimeFormatOptions) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('fr-FR', { ...o, timeZone: 'UTC' }).replace(/^1 /, '1er ');
  if (du === au) return `le ${f(du, { day: 'numeric', month: 'long', year: 'numeric' })}`;
  const debut = du.slice(0, 4) !== au.slice(0, 4) ? f(du, { day: 'numeric', month: 'long', year: 'numeric' }) : du.slice(5, 7) !== au.slice(5, 7) ? f(du, { day: 'numeric', month: 'long' }) : f(du, { day: 'numeric' });
  return `du ${debut} au ${f(au, { day: 'numeric', month: 'long', year: 'numeric' })}`;
}
