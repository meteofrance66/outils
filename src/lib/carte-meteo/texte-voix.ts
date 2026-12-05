/**
 * Texte envoyé à la voix de synthèse : les températures sont dites en « degrés », jamais en « degrés Celsius »
 * (Azure lit « 14 °C » « quatorze degrés Celsius »).
 */
export function texteVoix(texte: string): string {
  return (
    texte
      // 14 °C, 14°C, -3 ° C, 2,5ºC, 14° → « 14 degrés » (« 1 degré » au singulier).
      .replace(/(-?\d+(?:[.,]\d+)?)\s*[°º](?:\s*C\b)?/g, (_, n: string) => `${n} ${Math.abs(Number(n.replace(',', '.'))) < 2 && !/[.,]/.test(n) ? 'degré' : 'degrés'}`)
      // °C ou ° seuls (sans nombre devant).
      .replace(/[°º]\s*C\b/g, 'degrés')
      .replace(/[°º]/g, ' degrés')
      // « Celsius » écrit en toutes lettres.
      .replace(/\s*\bcelsius\b/gi, '')
      .replace(/\s+/g, ' ')
      .trim()
  );
}

const PLURIELS = /^(Hautes|Hauts|Deux|Alpes|Ardennes|Bouches|Côtes|Landes|Pyrénées|Vosges|Yvelines)\b/;
const FEMININS = new Set([
  'Aisne', 'Ardèche', 'Ariège', 'Aube', 'Aude', 'Charente', 'Charente-Maritime', 'Corrèze', 'Corse-du-Sud', 'Côte-d’Or', "Côte-d'Or", 'Creuse', 'Dordogne',
  'Drôme', 'Essonne', 'Eure', 'Gironde', 'Ille-et-Vilaine', 'Indre', 'Indre-et-Loire', 'Isère', 'Loire', 'Loire-Atlantique', 'Lozère', 'Manche', 'Marne',
  'Mayenne', 'Meurthe-et-Moselle', 'Meuse', 'Moselle', 'Nièvre', 'Oise', 'Orne', 'Saône-et-Loire', 'Sarthe', 'Savoie', 'Seine-Maritime', 'Seine-et-Marne',
  'Seine-Saint-Denis', 'Somme', 'Vendée', 'Vienne', 'Yonne', 'Corse', 'Guadeloupe', 'Martinique', 'Guyane',
]);
const SANS_ARTICLE = new Set(['Paris', 'Mayotte', 'Andorre', 'La Réunion']);

/** « sur les Pyrénées-Orientales », « sur l’Aude », « sur la Haute-Garonne », « sur le Gard », « en France »… */
export function surZone(nom: string): string {
  if (nom === 'France') return 'en France';
  if (SANS_ARTICLE.has(nom)) return `sur ${nom}`;
  if (PLURIELS.test(nom)) return `sur les ${nom}`;
  if (/^Haute-/.test(nom)) return `sur la ${nom}`;
  if (/^Haut-/.test(nom)) return `sur le ${nom}`;
  if (/^[AEIOUYÉÈÊÎÔH]/i.test(nom)) return `sur l’${nom}`;
  return `${FEMININS.has(nom) ? 'sur la' : 'sur le'} ${nom}`;
}
