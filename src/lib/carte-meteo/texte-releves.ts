import { prettyStationName } from '@/lib/obs/meteofrance';

/**
 * Texte « On a pu relever : » des observations en direct : les premières stations du classement, une par ligne.
 * Météo-France écrit les noms en majuscules, abrégés et sans accents (« CHARLEVILLE-MEZ ») : ils sont repris des communes du
 * département (public/climat/communes/<dep>.json).
 */
export interface Releve {
  nom: string;
  dep: string;
  valeur: number;
}

const NOMBRE = 15;
const NOMS_USUELS: Record<string, string> = { 'METZ FRESCATY': 'Metz' };

const cle = (nom: string) =>
  nom
    .replace(/_[A-Za-z0-9]+$/, '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim()
    .replace(/\bSTE\b/g, 'SAINTE')
    .replace(/\bST\b/g, 'SAINT');

/** Nom lisible d'une station : la commune de même nom (ou dont il est l'abréviation), sinon ses mots avec les accents des communes. */
export function nomStation(brut: string, communes: string[]): string {
  const k = cle(brut);
  if (NOMS_USUELS[k]) return NOMS_USUELS[k];
  const exacte = communes.find((c) => cle(c) === k);
  if (exacte) return exacte;
  // Abréviation : le dernier mot est coupé (« CHARLEVILLE MEZ »), pas un mot en moins (« SAINT LOUP » et « Saint-Loup-sur-Aujon »).
  const longues = k.length >= 8 ? communes.filter((c) => cle(c).startsWith(k) && cle(c)[k.length] !== ' ') : [];
  if (longues.length === 1) return longues[0];
  const mots = new Map(communes.flatMap((c) => c.split(/[\s'’-]+/)).map((m) => [cle(m), m]));
  return prettyStationName(brut).replace(/\p{L}{4,}/gu, (mot) => {
    const accentue = mots.get(cle(mot));
    return accentue ? mot[0] + accentue.slice(1).toLowerCase() : mot;
  });
}

/** `avecDep` : le numéro du département entre parenthèses après le nom (« à Tour Eiffel (75) »). */
export async function texteReleves(releves: Releve[], unite: string, decimales: number, signe = false, avecDep = true): Promise<string | null> {
  // Les cumuls nuls (pluie, soleil) ne sont pas des relevés à annoncer.
  const retenus = releves.filter((r) => !((unite === 'mm' || unite === 'h') && r.valeur <= 0)).slice(0, NOMBRE);
  if (!retenus.length) return null;
  const communes = new Map<string, string[]>();
  await Promise.all(
    [...new Set(retenus.map((r) => r.dep))].map(async (dep) => {
      const liste = await fetch(`/climat/communes/${dep}.json`)
        .then((r) => (r.ok ? (r.json() as Promise<[string, string][]>) : []))
        .catch(() => []);
      communes.set(dep, liste.map((c) => c[1]));
    })
  );
  const suffixe = unite === '°' ? '°C' : unite === '%' ? '%' : unite ? ` ${unite}` : '';
  const lignes = retenus.map((r) => `➡️${signe && r.valeur > 0 ? '+' : ''}${r.valeur.toFixed(decimales)}${suffixe} à ${nomStation(r.nom, communes.get(r.dep) ?? [])}${avecDep && r.dep ? ` (${r.dep})` : ''}`);
  return ['On a pu relever :', ...lignes].join('\n');
}
