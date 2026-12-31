import { cheminDe, type Entree } from './catalogue';

/**
 * L'entrée du catalogue qui correspond le mieux à la page ouverte : une ancre ou des paramètres qui correspondent
 * l'emportent sur la page seule (« ?carte=quiz » allume « Quiz », pas « Studio Presse »).
 */
export function entreeActive(entrees: Entree[], chemin: string, recherche: string, ancre: string): string | null {
  const ici = cheminDe(chemin);
  const params = new URLSearchParams(recherche);
  let meilleure: string | null = null;
  let note = 0;
  for (const e of entrees) {
    if (e.externe || cheminDe(e.href) !== ici) continue;
    const [avantAncre, sonAncre] = e.href.split('#');
    const sesParams = new URLSearchParams(avantAncre.split('?')[1] ?? '');
    let n = 1;
    if (sonAncre !== undefined) {
      if (sonAncre !== ancre) continue;
      n = 10;
    }
    let tous = true;
    for (const [k, v] of sesParams) {
      if (params.get(k) !== v) tous = false;
      n += 2;
    }
    if (!tous) continue;
    if (n > note) {
      note = n;
      meilleure = e.href;
    }
  }
  return meilleure;
}
