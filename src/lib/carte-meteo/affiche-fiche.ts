import type { Habillage, IdFormat, Mise } from './affiche-style';
import { contraste } from './affiche-controle';
import type { CaseClimat, CasesClimat, TonClimat } from './fiche-climat';

/** Cadre commun des affiches « fiche » (fiche climat d'une ville, bilan d'un département) : titre, rangées de cases, place du graphique, source ; fixe (t au bout) ou en train de se remplir (vidéo, GIF). */
const POLICE = "'Inter Meteo', Inter, 'Segoe UI', system-ui, Arial, sans-serif";
const TITRE = `'Montserrat Meteo', ${POLICE}`;
export const POLICES_FICHE = [`900 40px 'Montserrat Meteo'`, ...[500, 600, 700, 800, 900].map((g) => `${g} 18px 'Inter Meteo'`)];
/** Durée de la vidéo (s), et instant où tout est affiché. */
export const DUREE_FICHE = 9;
export const FIN_FICHE = 6;

export const TONS: Record<Exclude<TonClimat, 'temperature'>, string> = { pluie: '#1f66b8', soleil: '#f4b41c', gel: '#0e7490', chaleur: '#d23c2a', vent: '#5b6472' };
export const MOIS_COURTS = ['janv.', 'févr.', 'mars', 'avril', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

export interface Bloc { x: number; y: number; w: number; h: number }
interface Plan {
  haut: { x: number; y: number; w: number; titre: number; sous: number };
  annee: Bloc & { col: number };
  graphe: Bloc;
  jours: Bloc & { col: number };
  records: Bloc;
  pied: { x: number; bas: number; w: number };
}
const PLANS: Record<Exclude<IdFormat, 'print'>, Plan> = {
  '4x5': {
    haut: { x: 48, y: 30, w: 704, titre: 46, sous: 19 }, annee: { x: 48, y: 204, w: 704, h: 88, col: 4 }, graphe: { x: 48, y: 304, w: 704, h: 374 },
    jours: { x: 48, y: 690, w: 704, h: 88, col: 4 }, records: { x: 48, y: 790, w: 704, h: 124 }, pied: { x: 48, bas: 18, w: 704 },
  },
  '16x9': {
    haut: { x: 40, y: 36, w: 440, titre: 40, sous: 18 }, annee: { x: 40, y: 262, w: 440, h: 186, col: 2 }, graphe: { x: 504, y: 36, w: 736, h: 440 },
    jours: { x: 40, y: 460, w: 440, h: 186, col: 2 }, records: { x: 504, y: 490, w: 736, h: 156 }, pied: { x: 40, bas: 24, w: 1200 },
  },
  '9x16': {
    haut: { x: 40, y: 92, w: 640, titre: 44, sous: 20 }, annee: { x: 40, y: 280, w: 640, h: 184, col: 2 }, graphe: { x: 40, y: 476, w: 640, h: 340 },
    jours: { x: 40, y: 828, w: 640, h: 88, col: 4 }, records: { x: 40, y: 928, w: 640, h: 172 }, pied: { x: 40, bas: 112, w: 640 },
  },
};

/** Place du graphique quand la rangée « jours » est vide : celle-ci en plus, si elle est dans la même colonne. */
const grapheAgrandi = (p: Plan): Bloc => (p.jours.x === p.graphe.x ? { ...p.graphe, h: p.jours.y + p.jours.h - p.graphe.y } : p.graphe);

export interface TextesFiche { titre: string; sous: string; source: string; logo: HTMLImageElement | null; /** Image du fond animé, à la place de la couleur unie. */ fond?: CanvasImageSource | null }

export const hex = (c: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) as [number, number, number];
export const css = (c: readonly number[]) => `rgb(${c.map(Math.round).join(',')})`;
/** Encre lisible sur une couleur. */
export const encreSur = (c: readonly number[]) => (contraste([255, 255, 255], c) >= 4 ? '#ffffff' : '#202020');
/** Couleur d'un ton ; `temperature` : celle du thermomètre, donnée par l'affiche. */
export const couleurDuTon = (ton: TonClimat, temperature: readonly number[]): readonly number[] => (ton === 'temperature' ? temperature : hex(TONS[ton]));
/** Avancement d'un élément qui apparaît à `debut` et met `duree` secondes, avec un arrêt en douceur. */
export const avance = (t: number, debut: number, duree: number) => 1 - (1 - Math.max(0, Math.min(1, (t - debut) / duree))) ** 3;

export interface Contenu {
  cases: CasesClimat;
  pastille: string;
  /** Titre sur deux lignes : plus petit en hauteur, pour garder la place du sous-titre. */
  deuxLignes?: boolean;
  /** Pas de seconde rangée de cases : le graphique prend sa place. */
  sansJours?: boolean;
  /** Couleur des cases de température. */
  temperature: readonly number[];
  /** Dessine le graphique dans son bloc. */
  graphe: (o: Outils, g: Bloc) => void;
}
export interface Outils {
  ctx: CanvasRenderingContext2D;
  t: number;
  hab: Habillage;
  sombre: boolean;
  carte: string;
  bord: string;
  ecrire: (s: string, x: number, y: number, taille: number, graisse: number, couleur: string, max?: number, alignement?: CanvasTextAlign, police?: string) => void;
  boite: (b: Bloc, fond: string, trait: string | null, r?: number) => void;
}

export function dessinerCadre(ctx: CanvasRenderingContext2D, contenu: Contenu, mise: Mise, hab: Habillage, textes: TextesFiche, ratio: number, t = Infinity): void {
  const plan = PLANS[mise.id === 'print' ? '4x5' : mise.id];
  const { L, H } = mise;
  const sombre = hab.id === 'marine';
  const carte = sombre ? '#16244a' : '#ffffff';
  const bord = sombre ? 'rgba(255,255,255,0.14)' : hab.date.trait;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.globalAlpha = 1;
  ctx.fillStyle = hab.mer;
  ctx.fillRect(0, 0, L, H);
  if (textes.fond) ctx.drawImage(textes.fond, 0, 0, L, H);
  ctx.textBaseline = 'alphabetic';

  /** Écrit un texte, réduit s'il dépasse la largeur. */
  const ecrire = (s: string, x: number, y: number, taille: number, graisse: number, couleur: string, max = Infinity, alignement: CanvasTextAlign = 'left', police = POLICE) => {
    ctx.textAlign = alignement;
    ctx.font = `${graisse} ${taille}px ${police}`;
    const w = ctx.measureText(s).width;
    if (w > max) ctx.font = `${graisse} ${(taille * max) / w}px ${police}`;
    ctx.fillStyle = couleur;
    ctx.fillText(s, x, y);
  };
  const lignes = (s: string, max: number) => {
    const l: string[] = [];
    for (const mot of s.split(/ +/)) {
      const essai = l.length ? `${l[l.length - 1]} ${mot}` : mot;
      if (l.length && ctx.measureText(essai).width <= max) l[l.length - 1] = essai;
      else l.push(mot);
    }
    return l;
  };
  const boite = (b: Bloc, fond: string, trait: string | null, r = 12) => {
    ctx.beginPath();
    ctx.roundRect(b.x, b.y, b.w, b.h, r);
    ctx.fillStyle = fond;
    ctx.fill();
    if (trait) {
      ctx.strokeStyle = trait;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
  };

  /** Voile sous un texte posé directement sur un fond animé. */
  const voile = (b: Bloc) => {
    if (!textes.fond) return;
    ctx.globalAlpha = sombre ? 0.72 : 0.78;
    boite(b, sombre ? '#0b1533' : '#ffffff', null, 16);
    ctx.globalAlpha = 1;
  };
  voile({ x: plan.haut.x - 16, y: plan.haut.y - 12, w: plan.haut.w + 32, h: plan.annee.y - plan.haut.y + 2 });

  // Marque, pastille, titre et sous-titre.
  const { x: X, y: Y, w: W } = plan.haut;
  if (textes.logo) ctx.drawImage(textes.logo, X, Y - 4, (textes.logo.naturalWidth / textes.logo.naturalHeight) * 44, 44);
  else {
    ecrire('A', X, Y + 28, 25, 900, '#e00020');
    const a = ctx.measureText('A').width;
    ecrire('lertes-meteo.com', X + a, Y + 28, 25, 900, hab.signature);
  }
  const { cases, pastille } = contenu;
  const tp = mise.id === '16x9' ? 13 : 15;
  ctx.font = `800 ${tp}px ${POLICE}`;
  const voulue = ctx.measureText(pastille).width + 2 * tp;
  ctx.font = `900 25px ${POLICE}`;
  // En 16:9, la colonne est étroite : la pastille se resserre plutôt que de toucher la marque.
  const lp = textes.logo ? voulue : Math.min(voulue, W - ctx.measureText('Alertes-meteo.com').width - 14);
  if (mise.id !== '16x9' || !textes.logo) {
    boite({ x: X + W - lp, y: Y + 3, w: lp, h: 34 }, hab.date.fond, hab.date.trait, 17);
    ecrire(pastille, X + W - lp / 2, Y + 20 + tp * 0.36, tp, 800, hab.date.texte, lp - 16, 'center');
  }
  let taille = plan.haut.titre * (contenu.deuxLignes && mise.id !== '16x9' ? 0.8 : 1);
  const maj = textes.titre.toLocaleUpperCase('fr-FR');
  const blocs = () => maj.split('\n').flatMap((s) => lignes(s, W));
  ctx.font = `900 ${taille}px ${TITRE}`;
  let l = blocs();
  while (taille > 24 && (l.length > 2 || l.some((s) => ctx.measureText(s).width > W))) {
    taille -= 2;
    ctx.font = `900 ${taille}px ${TITRE}`;
    l = blocs();
  }
  // Le sous-titre (date et lieu) n'est jamais coupé : il se resserre un peu, puis le titre rapetisse.
  const limite = plan.annee.y - 10;
  let sous = plan.haut.sous;
  const debutSous = () => Y + 50 + taille * (0.25 + 1.12 * l.length) + sous;
  const lignesSous = () => {
    ctx.font = `600 ${sous}px ${POLICE}`;
    return lignes(textes.sous, W);
  };
  let ls = lignesSous();
  const deborde = () => debutSous() + (ls.length - 1) * sous * 1.3 > limite;
  while (deborde() && sous > plan.haut.sous - 3) {
    sous -= 1;
    ls = lignesSous();
  }
  while (deborde() && taille > 24) taille -= 1;
  let y = Y + 50 + taille;
  l.forEach((s) => {
    ecrire(s, X, y, taille, 900, hab.titre, W, 'left', TITRE);
    y += taille * 1.12;
  });
  y = debutSous();
  for (const s of ls) {
    if (y > limite) break;
    ecrire(s, X, y, sous, 600, hab.secondaire, W);
    y += sous * 1.3;
  }

  /** Rangée de cases ; `pleines` : tout en couleur (records), sinon fond clair et trait de couleur. */
  const rangee = (liste: CaseClimat[], b: Bloc, col: number, debut: number, pleines: boolean) => {
    const ecart = 10;
    const rangs = Math.ceil(liste.length / col);
    const w = (b.w - ecart * (col - 1)) / col;
    const h = (b.h - ecart * (rangs - 1)) / rangs;
    liste.forEach((c, i) => {
      const a = avance(t, debut + i * 0.18, 0.5);
      if (a <= 0) return;
      const x = b.x + (i % col) * (w + ecart);
      const haut = b.y + Math.floor(i / col) * (h + ecart) + (1 - a) * 14;
      const fond = couleurDuTon(c.ton, contenu.temperature);
      const [k, m] = [Math.min(1.25, h / 88), w - 28];
      ctx.globalAlpha = a;
      boite({ x, y: haut, w, h }, pleines ? css(fond) : carte, pleines ? null : bord);
      if (!pleines) {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(x, haut, w, h, 12);
        ctx.clip();
        ctx.fillStyle = css(fond);
        ctx.fillRect(x, haut, 6, h);
        ctx.restore();
      }
      const encre = pleines ? encreSur(fond) : hab.titre;
      const second = pleines ? encre : hab.secondaire;
      const milieu = haut + h / 2;
      ecrire(c.nom, x + 15, milieu - 20 * k, 15 * k, 700, second, m);
      ecrire(c.valeur, x + 15, milieu + 11 * k, 29 * k, 900, encre, m);
      ecrire(c.detail, x + 15, milieu + 32 * k, 14.5 * k, 600, second, m);
      ctx.globalAlpha = 1;
    });
  };
  // Sans la seconde rangée, en 16:9, la première prend toute la colonne.
  rangee(cases.annee, contenu.sansJours && plan.jours.x === plan.annee.x && plan.jours.x !== plan.graphe.x ? { ...plan.annee, h: plan.jours.y + plan.jours.h - plan.annee.y } : plan.annee, plan.annee.col, 0.2, false);
  rangee(cases.jours, plan.jours, plan.jours.col, 3.6, false);
  rangee(cases.records, plan.records, mise.id === '9x16' && cases.records.length === 4 ? 2 : cases.records.length, 4.5, true);

  contenu.graphe({ ctx, t, hab, sombre, carte, bord, ecrire, boite }, contenu.sansJours ? grapheAgrandi(plan) : plan.graphe);

  ctx.font = `500 13.5px ${POLICE}`;
  const pied = lignes(textes.source, plan.pied.w);
  if (textes.source) voile({ x: plan.pied.x - 12, y: H - plan.pied.bas - (pied.length - 1) * 17 - 19, w: plan.pied.w + 24, h: pied.length * 17 + 12 });
  ctx.font = `500 13.5px ${POLICE}`;
  pied.forEach((s, i) => ecrire(s, plan.pied.x, H - plan.pied.bas - (pied.length - 1 - i) * 17, 13.5, 500, hab.source, plan.pied.w));
}
