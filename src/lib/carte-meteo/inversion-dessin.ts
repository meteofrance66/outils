import type { Habillage, Mise } from './affiche-style';
import { avance, dessinerCadre, type Bloc, type Outils, type TextesFiche } from './affiche-fiche';
import { typographieFr } from './affiche-textes';

/** Affiche pédagogique « Pourquoi fait-il gris sous un anticyclone ? » : l'inversion de température en trois étapes. */
export const TITRE_INVERSION = typographieFr('Pourquoi fait-il gris\nsous un anticyclone ?');
export const SOUS_INVERSION = 'L’inversion de température, en trois étapes';
export const SOURCE_INVERSION = typographieFr('Schéma explicatif Alertes-Météo. Températures données en exemple ; hauteurs et distances non à l’échelle.');
export const ETAPES_INVERSION = [
  { nom: 'En haut, l’air descend', texte: 'Sous un anticyclone, l’air descend lentement. En descendant, il se réchauffe et s’assèche : en altitude, le ciel est bleu.' },
  { nom: 'La nuit, le sol se refroidit', texte: 'Ciel clair, peu de vent, longues nuits : le sol perd sa chaleur et refroidit l’air juste au-dessus. Cet air froid, plus lourd, reste en bas.' },
  { nom: 'L’air doux fait couvercle', texte: 'Il fait plus doux en haut qu’en bas : c’est l’inversion de température. L’humidité, coincée dessous, forme du brouillard et des nuages bas.' },
].map((e) => ({ nom: e.nom, texte: typographieFr(e.texte) }));
export const RESULTAT_INVERSION = {
  nom: typographieFr('Résultat : gris en plaine, soleil en montagne'),
  texte: 'Le gris s’en va quand le vent se lève, quand une perturbation arrive ou quand le soleil devient assez fort.',
  retenir: 'Anticyclone veut dire temps sec, pas toujours ciel bleu.',
};
export const TEXTE_INVERSION = [
  'Pourquoi fait-il gris sous un anticyclone ?', '',
  ...ETAPES_INVERSION.map((e, i) => `${i + 1}. ${e.nom}. ${e.texte}`), '',
  `${RESULTAT_INVERSION.nom}. ${RESULTAT_INVERSION.texte} ${RESULTAT_INVERSION.retenir}`,
].map(typographieFr).join('\n');

/** Place des trois étapes (l'une sous l'autre) et de la conclusion. */
const PLANS: Record<'4x5' | '16x9' | '9x16', { etapes: Bloc; fin: Bloc; image: number }> = {
  '4x5': { etapes: { x: 48, y: 206, w: 704, h: 602 }, fin: { x: 48, y: 820, w: 704, h: 118 }, image: 340 },
  '16x9': { etapes: { x: 504, y: 36, w: 736, h: 622 }, fin: { x: 40, y: 330, w: 440, h: 328 }, image: 350 },
  '9x16': { etapes: { x: 40, y: 282, w: 640, h: 676 }, fin: { x: 40, y: 970, w: 640, h: 146 }, image: 300 },
};
/** Hauteur de référence d'une scène : le dessin s'agrandit avec sa case. */
const HS = 190;
const SOL = 164;

type Ctx = CanvasRenderingContext2D;
const degrade = (ctx: Ctx, w: number, y0: number, y1: number, couleurs: [number, string][]) => {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  couleurs.forEach(([p, c]) => g.addColorStop(p, c));
  ctx.fillStyle = g;
  ctx.fillRect(0, y0, w, y1 - y0);
};
const forme = (ctx: Ctx, points: [number, number][], couleur: string) => {
  ctx.beginPath();
  points.forEach(([x, y]) => ctx.lineTo(x, y));
  ctx.closePath();
  ctx.fillStyle = couleur;
  ctx.fill();
};
const rond = (ctx: Ctx, x: number, y: number, r: number, couleur: string) => {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, 2 * Math.PI);
  ctx.fillStyle = couleur;
  ctx.fill();
};
function soleil(ctx: Ctx, x: number, y: number, r: number, tour: number) {
  ctx.strokeStyle = '#ffc21f';
  ctx.lineWidth = r * 0.2;
  ctx.lineCap = 'round';
  for (let i = 0; i < 10; i++) {
    const a = tour + (i * Math.PI) / 5;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * r * 1.35, y + Math.sin(a) * r * 1.35);
    ctx.lineTo(x + Math.cos(a) * r * 1.75, y + Math.sin(a) * r * 1.75);
    ctx.stroke();
  }
  rond(ctx, x, y, r, '#ffd43b');
}
/** Montagne enneigée à droite, plaine et village à gauche. */
function paysage(ctx: Ctx, w: number, nuit: boolean, village: boolean) {
  const [m1, m2, neige, herbe] = nuit ? ['#3a4668', '#2c3654', '#aab7d6', '#22384a'] : ['#8593a8', '#6b7a91', '#ffffff', '#7fae5b'];
  forme(ctx, [[w - 185, SOL + 2], [w - 122, 100], [w - 60, SOL + 2]], m2);
  forme(ctx, [[w - 138, SOL + 2], [w - 58, 46], [w + 26, SOL + 2]], m1);
  forme(ctx, [[w - 58, 46], [w - 79, 77], [w - 68, 72], [w - 58, 81], [w - 47, 71], [w - 36, 77]], neige);
  ctx.fillStyle = herbe;
  ctx.fillRect(0, SOL, w, HS - SOL);
  if (!village) return;
  const [mur, toit, fenetre] = nuit ? ['#56617f', '#3d2f3b', '#ffd873'] : ['#f3e9d8', '#b5533c', '#5d6b80'];
  const maison = (x: number, l: number, h: number) => {
    ctx.fillStyle = mur;
    ctx.fillRect(x, SOL + 4 - h, l, h);
    forme(ctx, [[x - 3, SOL + 4 - h], [x + l / 2, SOL - h - l * 0.42], [x + l + 3, SOL + 4 - h]], toit);
    ctx.fillStyle = fenetre;
    ctx.fillRect(x + l / 2 - 2.5, SOL + 9 - h, 5, 6);
  };
  maison(24, 24, 18);
  ctx.fillStyle = mur;
  ctx.fillRect(56, SOL - 26, 11, 30);
  forme(ctx, [[54, SOL - 26], [61.5, SOL - 46], [69, SOL - 26]], toit);
  maison(74, 28, 20);
}
/** Flèche verticale de longueur `l` ; vers le bas si `l` est positif. */
function fleche(ctx: Ctx, x: number, y: number, l: number, couleur: string, epais: number) {
  const s = Math.sign(l);
  ctx.strokeStyle = couleur;
  ctx.lineWidth = epais;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y + l - s * epais * 1.6);
  ctx.stroke();
  forme(ctx, [[x - epais * 1.5, y + l - s * epais * 1.9], [x + epais * 1.5, y + l - s * epais * 1.9], [x, y + l]], couleur);
}
function nuage(ctx: Ctx, x: number, y: number, r: number, couleur: string) {
  for (const [dx, dy, k] of [[-1.15, 0.25, 0.7], [0, 0, 1], [1.1, 0.2, 0.75]] as const) rond(ctx, x + dx * r, y + dy * r, r * k, couleur);
}

/** Scène d'une étape, dans une case de `w` × HS ; `t` fait bouger flèches et nuages. `petite` : sans les petits mots, illisibles en réduction. */
function scene(o: Outils, etape: number, w: number, t: number, petite = false) {
  const { ctx } = o;
  const etiquette = (s: string, x: number, y: number, fond: string, encre: string, voulue = 13) => {
    if (petite && voulue < 15) return;
    const taille = petite ? voulue * 1.75 : voulue;
    ctx.font = `800 ${taille}px 'Inter Meteo', Inter, 'Segoe UI', sans-serif`;
    const l = ctx.measureText(s).width + taille;
    o.boite({ x: x - l / 2, y: y - taille * 0.85, w: l, h: taille * 1.7 }, fond, null, taille * 0.85);
    o.ecrire(s, x, y + taille * 0.36, taille, 800, encre, Infinity, 'center');
  };
  if (etape === 0) {
    degrade(ctx, w, 0, SOL, [[0, '#2f86d6'], [1, '#c6e4f8']]);
    soleil(ctx, w - 26, 28, 13, t * 0.15);
    paysage(ctx, w, false, true);
    const recul = 5 * Math.sin(t * 2.2);
    for (const [x, y, l] of [[32, 34, 52], [86, 46, 44], [140, 34, 52]]) fleche(ctx, x, y + recul, l, '#f07a1a', 8);
    // « A » des cartes de pression : le centre de l'anticyclone.
    rond(ctx, 86, 25, 17, '#ffffff');
    o.ecrire('A', 86, 33, 23, 900, '#d2261b', Infinity, 'center');
    etiquette('l’air se réchauffe', 86, 106, '#ffffff', '#b4500b');
  } else if (etape === 1) {
    degrade(ctx, w, 0, SOL, [[0, '#0a1433'], [1, '#2a3f73']]);
    for (const [x, y, r] of [[16, 20, 1.2], [58, 40, 1], [104, 16, 1.4], [150, 34, 1], [186, 14, 1.2], [212, 46, 1], [30, 62, 1], [130, 60, 1.1]]) rond(ctx, x, y, r, '#ffffff');
    rond(ctx, w - 30, 28, 14, '#f5efd2');
    rond(ctx, w - 24, 24, 12, '#0e1a3e');
    paysage(ctx, w, true, true);
    // L'air froid s'accumule au ras du sol.
    degrade(ctx, w, 112, HS, [[0, 'rgba(90,190,255,0)'], [0.45, 'rgba(90,190,255,0.5)'], [1, 'rgba(120,205,255,0.72)']]);
    // La chaleur du sol s'échappe vers le ciel.
    for (const [i, x] of [40, 88, 136].entries()) {
      const p = (t * 0.35 + i * 0.33) % 1;
      fleche(ctx, x, 104 - 16 * p, -34, 'rgba(255,140,90,0.95)', 5);
    }
    etiquette('la chaleur s’en va', 88, 46, 'rgba(10,20,51,0.8)', '#ffb48f');
    etiquette('air froid', w - 52, SOL + 2, '#ffffff', '#0b5c94');
  } else {
    degrade(ctx, w, 0, 84, [[0, '#2f86d6'], [1, '#bfe0f6']]);
    degrade(ctx, w, 84, SOL, [[0, '#c9ced6'], [1, '#aeb5c0']]);
    soleil(ctx, 30, 30, 13, t * 0.15);
    paysage(ctx, w, false, true);
    // Tout ce qui est sous le couvercle est dans la grisaille.
    degrade(ctx, w, 104, HS, [[0, 'rgba(150,158,170,0.92)'], [0.45, 'rgba(165,172,183,0.55)'], [1, 'rgba(165,172,183,0.45)']]);
    const derive = 6 * Math.sin(t * 0.7);
    for (let x = -10; x < w + 30; x += 40) nuage(ctx, x + derive, 120 + (Math.round(x / 40) % 2) * 4, 16, '#8f98a6');
    for (let x = 8; x < w + 30; x += 42) nuage(ctx, x - derive, 107, 15, '#c3c9d2');
    // Couche d'air doux : le couvercle.
    degrade(ctx, w, 72, 96, [[0, 'rgba(255,150,60,0)'], [0.35, 'rgba(255,140,40,0.85)'], [0.75, 'rgba(255,140,40,0.85)'], [1, 'rgba(255,150,60,0)']]);
    if (!petite) o.ecrire('AIR DOUX = COUVERCLE', 12, 89, 12.5, 900, '#3d1a00');
    etiquette('10°C', w - 104, 46, '#e8590c', '#ffffff', 15);
    etiquette('2°C', 138, 146, '#1c5fa8', '#ffffff', 15);
  }
}

const COURTES = ['En haut, l’air descend et se réchauffe', 'La nuit, le sol refroidit l’air du bas', 'L’air doux fait couvercle : gris dessous'].map(typographieFr);
/** Les trois étapes en une bande, à mettre sous une carte ; `debut` : seconde où elle apparaît dans la vidéo. */
export function bandeInversion(o: Outils, b: Bloc, debut: number): void {
  const { ctx, t, sombre, carte, bord, hab, ecrire, boite } = o;
  const temps = Number.isFinite(t) ? t : 0;
  const a0 = avance(t, debut, 0.5);
  if (a0 <= 0) return;
  ctx.globalAlpha = a0;
  ecrire('Pourquoi ce gris ? L’air doux d’altitude enferme l’humidité près du sol', b.x, b.y + 17, 18, 900, sombre ? '#ff8a7a' : '#c8102e', b.w);
  const ecart = 10;
  const [w, y0, h] = [(b.w - 2 * ecart) / 3, b.y + 26, b.h - 26];
  const image = h - 58;
  COURTES.forEach((texte, i) => {
    const a = avance(t, debut + 0.2 + i * 0.6, 0.6);
    if (a <= 0) return;
    const [x, y] = [b.x + i * (w + ecart), y0 + (1 - a) * 12];
    ctx.globalAlpha = a;
    boite({ x, y, w, h }, carte, bord);
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, w, image, [12, 12, 0, 0]);
    ctx.clip();
    const k = image / HS;
    ctx.translate(x, y);
    ctx.scale(k, k);
    scene(o, i, w / k, temps, true);
    ctx.restore();
    rond(ctx, x + 20, y + image + 5, 13, '#e00020');
    ecrire(String(i + 1), x + 20, y + image + 11, 17, 900, '#ffffff', Infinity, 'center');
    ctx.font = "800 15px 'Inter Meteo', Inter, 'Segoe UI', sans-serif";
    const [l, max] = [[] as string[], w - 50];
    for (const mot of texte.split(' ')) {
      const essai = l.length ? `${l[l.length - 1]} ${mot}` : mot;
      if (l.length && ctx.measureText(essai).width <= max) l[l.length - 1] = essai;
      else l.push(mot);
    }
    l.forEach((s, n) => ecrire(s, x + 40, y + image + 34 + (n - (l.length - 1) / 2) * 17, 15, 800, hab.titre, max));
    ctx.globalAlpha = 1;
  });
  ctx.globalAlpha = 1;
}

export function dessinerInversion(ctx: Ctx, mise: Mise, hab: Habillage, textes: TextesFiche, ratio: number, instant = Infinity): void {
  const plan = PLANS[mise.id === 'print' ? '4x5' : mise.id];
  dessinerCadre(ctx, {
    cases: { annee: [], jours: [], records: [] },
    pastille: 'COMPRENDRE LA MÉTÉO',
    temperature: [0, 0, 0],
    deuxLignes: true,
    graphe(o) {
      const { t, sombre, carte, bord, ecrire, boite } = o;
      const temps = Number.isFinite(t) ? t : 0;
      const rouge = sombre ? '#ff8a7a' : '#c8102e';
      /** Paragraphe sur `max` de large ; rend la ligne suivante. */
      const paragraphe = (s: string, x: number, y: number, taille: number, graisse: number, couleur: string, max: number) => {
        ctx.font = `${graisse} ${taille}px 'Inter Meteo', Inter, 'Segoe UI', sans-serif`;
        const l: string[] = [];
        for (const mot of s.split(' ')) {
          const essai = l.length ? `${l[l.length - 1]} ${mot}` : mot;
          if (l.length && ctx.measureText(essai).width <= max) l[l.length - 1] = essai;
          else l.push(mot);
        }
        l.forEach((x1, i) => ecrire(x1, x, y + i * taille * 1.32, taille, graisse, couleur, max));
        return y + l.length * taille * 1.32;
      };

      const ecart = 11;
      const b = plan.etapes;
      const h = (b.h - 2 * ecart) / 3;
      ETAPES_INVERSION.forEach((e, i) => {
        const a = avance(t, 0.3 + i * 1.7, 0.7);
        if (a <= 0) return;
        const y = b.y + i * (h + ecart) + (1 - a) * 18;
        ctx.globalAlpha = a;
        boite({ x: b.x, y, w: b.w, h }, carte, bord);
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(b.x, y, plan.image, h, [12, 0, 0, 12]);
        ctx.clip();
        const k = h / HS;
        ctx.translate(b.x, y);
        ctx.scale(k, k);
        scene(o, i, plan.image / k, temps);
        ctx.restore();
        const x = b.x + plan.image + 18;
        const max = b.w - plan.image - 34;
        rond(ctx, x + 16, y + 31, 16, '#e00020');
        ecrire(String(i + 1), x + 16, y + 38, 20, 900, '#ffffff', Infinity, 'center');
        const suite = paragraphe(e.nom, x + 42, y + 38, 19, 800, hab.titre, max - 42);
        paragraphe(e.texte, x, Math.max(suite, y + 62) + 10, 17, 500, hab.secondaire, max);
        ctx.globalAlpha = 1;
      });

      const a = avance(t, 5.3, 0.7);
      if (a <= 0) return;
      const f = plan.fin;
      ctx.globalAlpha = a;
      boite(f, sombre ? '#22335f' : '#fff3d6', sombre ? bord : '#f0cf87');
      const grand = mise.id === '16x9';
      const corps = grand ? 20 : mise.id === '9x16' ? 18 : 16;
      const [m, max] = [grand ? 22 : 18, f.w - (grand ? 44 : 36)];
      let y = paragraphe(RESULTAT_INVERSION.nom, f.x + m, f.y + (grand ? 46 : 31), grand ? 28 : 21, 900, hab.titre, max);
      y = paragraphe(RESULTAT_INVERSION.texte, f.x + m, y + (grand ? 10 : -1), corps, 600, hab.titre, max);
      paragraphe(RESULTAT_INVERSION.retenir, f.x + m, y + (grand ? 18 : 3), corps, 800, rouge, max);
      ctx.globalAlpha = 1;
    },
  }, mise, hab, textes, ratio, instant);
}
