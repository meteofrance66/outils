import { familleDe, normaliser, type Entree } from './catalogue';

/** Les mots de la recherche, sans accents ; les mots de deux lettres ou moins (« de », « la ») ne filtrent pas. */
const termesDe = (q: string) => normaliser(q).split(/[\s-]+/).filter((t) => t.length > 2 || /^\d+$/.test(t));

/**
 * Recherche dans le catalogue : tous les mots doivent se trouver dans le libellé, les mots-clés, la rubrique ou la famille.
 * Classement : mot au début du libellé, puis dans le libellé, puis ailleurs ; à égalité, les outils du menu passent devant.
 */
export function chercher(q: string, entrees: Entree[], max = 40): Entree[] {
  const termes = termesDe(q);
  if (termes.length === 0) return [];
  const notes: { e: Entree; note: number }[] = [];
  for (const e of entrees) {
    const libelle = normaliser(e.libelle);
    const reste = normaliser([e.mots ?? '', e.rubrique ?? '', familleDe(e.famille).titre].join(' '));
    let note = 0;
    let complet = true;
    for (const t of termes) {
      if (new RegExp(`(^|[^a-z0-9])${t}`).test(libelle)) note += 3;
      else if (libelle.includes(t)) note += 2;
      else if (reste.includes(t)) note += 1;
      else {
        complet = false;
        break;
      }
    }
    if (complet) notes.push({ e, note: note + (e.menu === false ? 0 : 0.5) });
  }
  return notes
    .sort((a, b) => b.note - a.note || a.e.libelle.localeCompare(b.e.libelle, 'fr'))
    .slice(0, max)
    .map((x) => x.e);
}
