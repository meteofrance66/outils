import { CHIFFRES, dessinerPied, dessinerTitre, TEXTE } from '@/lib/climat-video/habillage';
import { PERIODES_2100, texteEcart2100, texteValeur2100, THEMES_2100, valeurs2100, type Commune2100, type Theme2100 } from './donnees';

/** Formats de l'image, en pixels. */
export const FORMATS_2100 = [
  { id: 'portrait', nom: 'Portrait 1080×1350', L: 1080, H: 1350 },
  { id: 'carre', nom: 'Carré 1080×1080', L: 1080, H: 1080 },
  { id: 'paysage', nom: 'Paysage 1920×1080', L: 1920, H: 1080 },
] as const;
export type Format2100 = (typeof FORMATS_2100)[number];

const SOURCES = ['Météo-France, DRIAS TRACC-2023, médiane des modèles, grille de 8 km.', 'Projections : une tendance, pas la prévision d’une année donnée.'];
const RECHAUFFEMENT = ['référence', 'France à +2°C', 'France à +2,7°C', 'France à +4°C'];

/** Texte ramené à la largeur donnée en réduisant la police, jamais en l'écrasant. */
function ecrire(ctx: CanvasRenderingContext2D, texte: string, x: number, y: number, police: (t: number) => string, taille: number, largeur: number) {
  let t = taille;
  ctx.font = police(t);
  while (t > 12 && ctx.measureText(texte).width > largeur) ctx.font = police(--t);
  ctx.fillText(texte, x, y);
}

/** Image « Ma commune en 2100 » : un indicateur par ligne, une colonne par période, l'écart à 1976-2005 sous chaque valeur. */
export function dessiner2100(ctx: CanvasRenderingContext2D, f: Format2100, commune: Commune2100, themeId: Theme2100, logo: HTMLImageElement | null, adresse: string) {
  const theme = THEMES_2100.find((t) => t.id === themeId)!;
  const { L, H } = f;
  const marge = 48;
  const W = L - 2 * marge;
  ctx.save();
  ctx.textBaseline = 'alphabetic';
  const fond = ctx.createLinearGradient(0, 0, 0, H);
  fond.addColorStop(0, '#0b1326');
  fond.addColorStop(0.45, '#14203c');
  fond.addColorStop(1, '#0b1326');
  ctx.fillStyle = fond;
  ctx.fillRect(0, 0, L, H);

  const bas = dessinerTitre(ctx, `${commune.nom} [en 2100]`, 34, H > 1200 ? 150 : 96, H > 1200 ? 92 : 80, () => 1, W, marge);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#d6e2f3';
  ecrire(ctx, `${theme.emoji} ${theme.nom} : ce qui change`, marge, bas + 44, (t) => `700 ${t}px ${TEXTE}`, 34, W);

  // En-tête des colonnes : la période, et le réchauffement de la France depuis l'ère préindustrielle.
  const haut = bas + 72;
  const pied = H - 108;
  const hEntete = 76;
  const ecartCol = 12;
  const enLigne = L > 1080;
  // Paysage : le nom de l'indicateur occupe une colonne à gauche ; sinon, il passe au-dessus des valeurs.
  const wNom = enLigne ? 560 : 0;
  const wCol = (W - wNom - 3 * ecartCol) / 4;
  const xCol = (k: number) => marge + wNom + k * (wCol + ecartCol);
  ctx.textAlign = 'center';
  PERIODES_2100.forEach((p, k) => {
    ctx.fillStyle = theme.couleurs[k];
    ctx.beginPath();
    ctx.roundRect(xCol(k), haut, wCol, hEntete, 14);
    ctx.fill();
    ctx.fillStyle = '#0d172c';
    ecrire(ctx, p, xCol(k) + wCol / 2, haut + 42, (t) => `800 ${t}px ${CHIFFRES}`, 44, wCol - 16);
    ecrire(ctx, RECHAUFFEMENT[k], xCol(k) + wCol / 2, haut + 66, (t) => `700 ${t}px ${TEXTE}`, 20, wCol - 16);
  });

  const n = theme.indicateurs.length;
  const y0 = haut + hEntete + 14;
  const hLigne = Math.min((pied - 34 - y0) / n, 210);
  theme.indicateurs.forEach((ind, i) => {
    const y = y0 + i * hLigne;
    const h = hLigne - 12;
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    ctx.beginPath();
    ctx.roundRect(marge, y, W, h, 14);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    const tNom = enLigne ? 32 : Math.min(30, h * 0.21);
    ecrire(ctx, ind.nom, marge + 20, enLigne ? y + h / 2 + 11 : y + tNom + 10, (t) => `700 ${t}px ${TEXTE}`, tNom, enLigne ? wNom - 40 : W - 40);
    const zone = enLigne ? { y, h } : { y: y + tNom + 14, h: h - tNom - 14 };
    const v = valeurs2100(commune, ind.champ);
    ctx.textAlign = 'center';
    v.forEach((x, k) => {
      const milieu = xCol(k) + wCol / 2;
      const tVal = Math.min(74, zone.h * 0.58);
      ctx.fillStyle = theme.couleurs[k];
      ecrire(ctx, texteValeur2100(ind, x), milieu, zone.y + zone.h * 0.56, (t) => `800 ${t}px ${CHIFFRES}`, tVal, wCol - 16);
      ctx.fillStyle = '#d6e2f3';
      if (k) ecrire(ctx, texteEcart2100(ind, v[0], x), milieu, zone.y + zone.h * 0.88, (t) => `700 ${t}px ${TEXTE}`, Math.min(28, zone.h * 0.27), wCol - 12);
    });
  });

  ctx.textAlign = 'left';
  dessinerPied(ctx, { sources: SOURCES }, { taillePolices: 1, animFin: false, adresse }, { pied }, { fin: -1 }, logo, W, marge);
  ctx.restore();
}
