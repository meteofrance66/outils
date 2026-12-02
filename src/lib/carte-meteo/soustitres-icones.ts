/**
 * Icônes dans les sous-titres de la vidéo : certains mots du texte parlé (soleil, pluie, rafales, gel…) reçoivent un picto du jeu
 * Alertes Météo, collé au mot. Quatre niveaux : aucune, faible (quelques mots forts, espacés), beaucoup (tous les mots reconnus),
 * XXL (tous les mots reconnus, plus un très grand picto au-dessus du texte quand le mot est dit).
 */
import { cheminPictoImage } from './pictos';

export type NiveauIcones = 'aucune' | 'faible' | 'beaucoup' | 'xxl';

export const NIVEAUX_ICONES: { id: NiveauIcones; libelle: string }[] = [
  { id: 'aucune', libelle: 'Aucune' },
  { id: 'faible', libelle: 'Faible' },
  { id: 'beaucoup', libelle: 'Beaucoup' },
  { id: 'xxl', libelle: 'XXL' },
];

interface Regle {
  /** Radical du mot (sans accents ni majuscules). */
  re: RegExp;
  /** Picto Alertes Météo (« am:… »). */
  id: string;
  /** Mot fort : gardé même au niveau « faible ». */
  fort?: boolean;
}

const REGLES: Regle[] = [
  { re: /^(soleil|ensoleill|solaire)/, id: 'am:soleil', fort: true },
  { re: /^(pluie|pluvi|averse|ondee|giboulee)/, id: 'am:pluie', fort: true },
  { re: /^(bruine|crachin)/, id: 'am:bruine' },
  { re: /^(orage|orageu|foudre|eclair)/, id: 'am:orage', fort: true },
  { re: /^(neige|neigeu|neiger|flocon)/, id: 'am:neige', fort: true },
  { re: /^(grele|grelon|gresil)/, id: 'am:grele', fort: true },
  { re: /^(rafale|bourrasque)/, id: 'am:rafales', fort: true },
  { re: /^(vent|vents|venteux|venteuse|venteuses|mistral)$/, id: 'am:vent', fort: true },
  { re: /^(tramontane)$/, id: 'am:tramontane', fort: true },
  { re: /^(tempete)/, id: 'am:tempete', fort: true },
  { re: /^(tornade|trombe)/, id: 'am:tornade', fort: true },
  { re: /^(gel|gelee|gelees|geler|givre|givrant|givrante)$/, id: 'am:gel', fort: true },
  { re: /^(verglas|verglacant)/, id: 'am:verglas', fort: true },
  { re: /^(canicule)/, id: 'am:canicule', fort: true },
  { re: /^(chaud|chaude|chauds|chaudes|chaleur|brulant)/, id: 'am:thermometre-chaud', fort: true },
  { re: /^(froid|froide|froids|froides|glacial|glaciale)/, id: 'am:thermometre-froid', fort: true },
  { re: /^(frais|fraiche|fraiches)$/, id: 'am:thermometre-froid' },
  { re: /^(eclaircie|eclaircies|degage|degagee|belle|belles)$/, id: 'am:eclaircies' },
  { re: /^(nuage|nuages|nuageux|nuageuse|nuageuses|gris|grise|grisaille|maussade)$/, id: 'am:nuageux' },
  { re: /^(couvert|couverte|couverts|couvertes)$/, id: 'am:couvert' },
  { re: /^(brouillard|brouillards)$/, id: 'am:brouillard' },
  { re: /^(brume|brumes|brumeux|brumeuse)$/, id: 'am:brume' },
  { re: /^(arcenciel)/, id: 'am:arc-en-ciel' },
  { re: /^(mer|vague|vagues|houle|maritime|littoral)$/, id: 'am:vagues' },
  { re: /^(nuit|nocturne|soiree)$/, id: 'am:nuit-claire' },
  { re: /^(matin|matinee|aube)$/, id: 'am:lever-soleil' },
  { re: /^(crepuscule)$/, id: 'am:coucher-soleil' },
  { re: /^(inondation|inondations|crue|crues)$/, id: 'am:inondation' },
  { re: /^(secheresse)$/, id: 'am:secheresse' },
  { re: /^(avalanche|avalanches)$/, id: 'am:avalanche' },
  { re: /^(uv)$/, id: 'am:uv' },
  { re: /^(pollen|pollens)$/, id: 'am:pollen' },
  { re: /^(humidite)$/, id: 'am:humidite' },
];

/** Mot réduit à son radical de recherche : minuscules, sans accents ni ponctuation, après l'apostrophe (« d'orages » → « orages »). */
const normaliser = (mot: string) =>
  (mot
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9'’-]/g, '')
    .split(/['’]/)
    .pop() ?? '')
    .replace(/-/g, '');

/** Distance minimale (en mots) avant de reprendre le même picto, selon le niveau. */
const ECART_MEME_ICONE: Record<NiveauIcones, number> = { aucune: 0, faible: 14, beaucoup: 4, xxl: 4 };
/** Distance minimale (en mots) entre deux icônes, quels qu'ils soient, au niveau « faible ». */
const ECART_ICONES_FAIBLE = 8;

const cache = new Map<string, (string | null)[]>();

/**
 * Chemin de l'image de chaque mot (null : pas d'icône). Les mots reconnus sont ceux du dictionnaire ; « faible » ne garde que les
 * mots forts, assez espacés, sans répéter le même picto de près ; « beaucoup » et « XXL » gardent tous les mots reconnus.
 */
export function iconesDesMots(mots: string[], niveau: NiveauIcones): (string | null)[] {
  if (niveau === 'aucune' || mots.length === 0) return mots.map(() => null);
  const cle = `${niveau}|${mots.join(' ')}`;
  const connu = cache.get(cle);
  if (connu) return connu;
  const dernier = new Map<string, number>();
  let derniereIcone = -Infinity;
  const o = mots.map((mot, i) => {
    const n = normaliser(mot);
    const regle = n ? REGLES.find((r) => r.re.test(n)) : undefined;
    if (!regle || (niveau === 'faible' && !regle.fort)) return null;
    const chemin = cheminPictoImage(regle.id);
    if (!chemin) return null;
    if (niveau === 'faible' && i - derniereIcone < ECART_ICONES_FAIBLE) return null;
    if (i - (dernier.get(regle.id) ?? -Infinity) < ECART_MEME_ICONE[niveau]) return null;
    dernier.set(regle.id, i);
    derniereIcone = i;
    return chemin;
  });
  if (cache.size > 40) cache.clear();
  cache.set(cle, o);
  return o;
}

/** Fichiers images à charger pour ces sous-titres. */
export const fichiersIcones = (mots: string[], niveau: NiveauIcones): string[] => [...new Set(iconesDesMots(mots, niveau).filter((f): f is string => !!f))];
