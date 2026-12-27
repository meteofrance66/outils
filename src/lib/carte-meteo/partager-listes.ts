/**
 * Listes identiques gardées en un seul exemplaire, sans changer une seule valeur.
 *
 * Les prévisions se répètent beaucoup : deux communes sur le même point de grille, cent heures sans orage ni neige, le même vent pour
 * plusieurs tronçons de route… Mesuré le 27 décembre 2026 : 338 Mo → 165 Mo pour les 5 modèles préchauffés, 126 Mo → 46 Mo pour les
 * résumés des affiches. Les données passées ici sont ensuite en lecture seule : copier une liste avant de la modifier.
 */
export interface Registre {
  listes: Map<string, unknown[]>;
  rangs: Map<unknown[], number>;
}
export const nouveauRegistre = (): Registre => ({ listes: new Map(), rangs: new Map() });

const estObjet = (x: unknown): x is object => typeof x === 'object' && x !== null;

function partagerListe(liste: unknown[], r: Registre): unknown[] {
  let cle: string;
  if (!liste.some(estObjet)) cle = JSON.stringify(liste);
  else {
    for (let i = 0; i < liste.length; i++) liste[i] = partagerListes(liste[i], r);
    // Liste de listes : comparée par les exemplaires déjà partagés. Une liste d'objets n'est pas partagée elle-même.
    if (!liste.every(Array.isArray)) return liste;
    cle = `#${liste.map((x) => r.rangs.get(x as unknown[]) ?? '?').join()}`;
    if (cle.includes('?')) return liste;
  }
  const connue = r.listes.get(cle);
  // Contrôle valeur par valeur : JSON écrit de la même façon « null » et « NaN ».
  if (connue) return connue.every((x, i) => Object.is(x, liste[i])) ? connue : liste;
  r.listes.set(cle, liste);
  r.rangs.set(liste, r.rangs.size);
  return liste;
}

/** Remplace dans `noeud` (modifié sur place) chaque liste déjà rencontrée par son premier exemplaire. */
export function partagerListes<T>(noeud: T, r: Registre = nouveauRegistre()): T {
  if (Array.isArray(noeud)) return partagerListe(noeud, r) as T;
  if (!estObjet(noeud)) return noeud;
  const objet = noeud as Record<string, unknown>;
  for (const [nom, valeur] of Object.entries(objet)) {
    const partagee = partagerListes(valeur, r);
    if (partagee !== valeur) objet[nom] = partagee;
  }
  return noeud;
}
