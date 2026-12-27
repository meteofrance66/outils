/**
 * Copie indépendante d'un petit texte découpé dans un gros fichier. Node ne recopie pas un morceau de 13 caractères ou plus : il garde un
 * renvoi vers le texte d'origine, donc le fichier entier reste en mémoire tant que le morceau sert. À utiliser pour tout nom gardé
 * longtemps après la lecture d'un CSV (sinon : 200 Mo retenus pour les noms de 1 900 stations).
 */
export const detacher = (texte: string): string => Buffer.from(texte, 'utf8').toString('utf8');
