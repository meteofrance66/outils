import { partagerListes } from './partager-listes';

/**
 * Allège en mémoire l'extrait d'un département sans changer une seule valeur.
 *
 * Une même commune figure dans plusieurs listes (villes, montagne, altitudes) et chaque série porte sa propre liste d'heures :
 * les 96 départements des 5 modèles préchauffés prenaient 543 Mo, contre 306 Mo une fois les exemplaires identiques partagés.
 * Les extraits sont donc en lecture seule : copier une série avant de la modifier.
 */
interface CommuneExtrait {
  code: string;
}
interface ExtraitAllegeable<V extends CommuneExtrait> {
  villes: V[];
  montagne: V[];
  montagneAlt?: Record<number, V[]>;
  bassesAlt?: Record<number, V[]>;
}

/** Listes d'heures déjà rencontrées ; partagées entre les départements d'un même passage. */
const heuresConnues = new Map<string, string[]>();
/** Au-delà, les plus anciennes sont oubliées (passages précédents). */
const MAX_HEURES = 60;

function heuresPartagees(t: string[]): string[] {
  const cle = `${t.length}|${t[0]}|${t[t.length - 1]}`;
  const connue = heuresConnues.get(cle);
  if (connue) return connue.every((x, i) => x === t[i]) ? connue : t;
  heuresConnues.set(cle, t);
  if (heuresConnues.size > MAX_HEURES) heuresConnues.delete(heuresConnues.keys().next().value as string);
  return t;
}

/** Remplace chaque liste d'heures (champ `t`) par l'exemplaire partagé. */
function partagerHeures(noeud: unknown): void {
  if (!noeud || typeof noeud !== 'object') return;
  if (Array.isArray(noeud)) {
    if (noeud[0] && typeof noeud[0] === 'object') noeud.forEach(partagerHeures);
    return;
  }
  const objet = noeud as Record<string, unknown>;
  for (const [nom, valeur] of Object.entries(objet)) {
    if (nom === 't' && Array.isArray(valeur) && typeof valeur[0] === 'string') objet.t = heuresPartagees(valeur as string[]);
    else partagerHeures(valeur);
  }
}

export function allegerExtrait<V extends CommuneExtrait, E extends ExtraitAllegeable<V>>(extrait: E & ExtraitAllegeable<V>): E {
  // Exemplaires d'une commune, avec leur contenu : seuls deux contenus strictement identiques sont partagés.
  const connues = new Map<string, V>();
  const uniques = (liste: V[]): V[] =>
    liste.map((ville) => {
      const contenu = JSON.stringify(ville);
      const connue = connues.get(contenu);
      if (connue) return connue;
      connues.set(contenu, ville);
      return ville;
    });
  extrait.villes = uniques(extrait.villes);
  extrait.montagne = uniques(extrait.montagne);
  for (const groupes of [extrait.montagneAlt, extrait.bassesAlt]) {
    if (groupes) for (const seuil of Object.keys(groupes)) groupes[Number(seuil)] = uniques(groupes[Number(seuil)]);
  }
  // Puis les listes de valeurs identiques (même point de grille, heures sans orage ni neige…) ; les heures en dernier, communes à tous les départements.
  partagerListes(extrait);
  partagerHeures(extrait);
  return extrait;
}
