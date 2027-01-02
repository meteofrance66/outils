import { HABILLAGES, type Habillage, type IdHabillage, type Mise } from '@/lib/carte-meteo/affiche-style';
import type { Palette } from '@/lib/carte-meteo/video-neige';
import { ecrireNeige, lire, placeDans, type CadreRelief, type ChampNeige } from './calcul';
import { fractionNeige, GRADIENT } from './physique';
import { altitudeEn, Appareil, type Montagne3D, type Rendu } from './rendu';
import { lieu3D, type Lieu3D, type Secteur3D, type Vue3D } from './secteurs';

/** Affiche « Neige en 3D » : ciel, montagne, flocons, noms et épaisseurs, titre, date, légende et sources, dessinés sur un canevas. */
export type Contenu = 'sol' | 'fraiche';
export interface Scene {
  secteur: Secteur3D;
  montagne: Montagne3D;
  champ: ChampNeige;
  contenu: Contenu;
  rendu: Rendu;
  palette: Palette;
  habillage: IdHabillage;
  mise: Mise;
  titre: string;
  sousTitre: string;
  source: string;
  logo: HTMLImageElement | null;
}

const POLICE = "'Inter Meteo', Inter, 'Segoe UI', system-ui, Arial, sans-serif";
const TITRE = `'Montserrat Meteo', ${POLICE}`;
/** Où tombe le milieu du secteur dans l'image. */
const CENTRES: Record<string, [number, number]> = { '4x5': [0.5, 0.575], '16x9': [0.53, 0.56], '9x16': [0.5, 0.53] };
const NB_LIEUX: Record<string, number> = { '4x5': 10, '16x9': 13, '9x16': 9 };

export const appareilPour = (s: Pick<Scene, 'montagne' | 'mise'>, vue: Vue3D, ratio = 1) => new Appareil(s.montagne.relief, vue, s.mise.L * ratio, s.mise.H * ratio, CENTRES[s.mise.id] ?? CENTRES['4x5']);

/** Épaisseur à un lieu : pour une station de ski, en bas et en haut des pistes. */
export function neigeDuLieu(neige: Float32Array, cadre: CadreRelief, l: Lieu3D): { bas: number; haut: number | null } {
  const { u, v } = placeDans(cadre, l.lat, l.lon);
  return { bas: lire(neige, u, v, l.alt), haut: l.haut ? lire(neige, u, v, l.haut) : null };
}

const quand = (ms: number) => {
  const d = new Date(ms);
  const f = (o: Intl.DateTimeFormatOptions) => d.toLocaleString('fr-FR', { timeZone: 'Europe/Paris', ...o });
  return [f({ weekday: 'short', day: 'numeric', month: 'short' }).toUpperCase(), `${Number(f({ hour: '2-digit', hourCycle: 'h23' }).replace(/\D/g, ''))}h00`];
};

/** Coupe un texte en lignes ; les mots entre crochets sont surlignés et ne se séparent pas du crochet. */
function lignesDe(ctx: CanvasRenderingContext2D, texte: string, largeur: number): string[] {
  const lignes: string[] = [];
  for (const bloc of texte.split('\n')) {
    let l = '';
    for (const mot of bloc.split(' ')) {
      const essai = l ? `${l} ${mot}` : mot;
      if (l && ctx.measureText(essai.replace(/[[\]]/g, '')).width > largeur) {
        lignes.push(l);
        l = mot;
      } else l = essai;
    }
    lignes.push(l);
  }
  return lignes;
}

/** Mêmes flocons à chaque passage : place, vitesse et décalage tirés d'une suite fixe. */
const GOUTTES = (() => {
  let g = 7;
  const h = () => (g = (g * 16807) % 2147483647) / 2147483647;
  return Array.from({ length: 900 }, () => ({ u: h(), v: h(), phase: h(), vitesse: 0.75 + h() * 0.5, seuil: h(), taille: h() }));
})();

type Boite = { x: number; y: number; w: number; h: number };
type Trait = { x0: number; x1: number; y0: number; y1: number };
/** Places possibles d'une étiquette au-dessus de son point : part de la largeur, puis hauteur. */
const DECALAGES = [[0, 24], [0, 48], [0.4, 30], [-0.4, 30], [0.4, 62], [-0.4, 62], [0, 80]];
const boite = (p: { x: number; y: number }, w: number, d: number, L: number): Boite => ({ x: Math.max(8, Math.min(L - w - 8, p.x - w / 2 + DECALAGES[d][0] * w)), y: p.y - DECALAGES[d][1] - 46, w, h: 46 });
const traitVers = (q: Boite, p: { x: number; y: number }): Trait => {
  const x = Math.max(q.x + 12, Math.min(q.x + q.w - 12, p.x));
  return { x0: Math.min(x, p.x), x1: Math.max(x, p.x), y0: q.y + q.h, y1: p.y };
};
const croise = (q: Boite, r: Trait) => r.x1 > q.x - 4 && r.x0 < q.x + q.w + 4 && r.y1 > q.y - 4 && r.y0 < q.y + q.h + 4;
const touche = (q: Boite, o: Boite) => q.x < o.x + o.w + 5 && o.x < q.x + q.w + 5 && q.y < o.y + o.h + 5 && o.y < q.y + q.h + 5;
const contient = (o: Boite, p: { x: number; y: number }) => p.x > o.x - 5 && p.x < o.x + o.w + 5 && p.y > o.y - 5 && p.y < o.y + o.h + 5;

/** Lieux à écrire, dans l'ordre du secteur : visibles et sans se toucher dans toutes les vues données. */
function placerEtiquettes(ctx: CanvasRenderingContext2D, s: Scene, vues: Vue3D[], prises: Boite[], hautLibre: number, basSources: number) {
  const { L } = s.mise;
  const { relief } = s.montagne;
  const parVue = vues.map((v) => ({ app: appareilPour(s, v), boites: [...prises], traits: [] as Trait[], points: [] as { x: number; y: number }[] }));
  const choisis: { l: Lieu3D; w: number; decalage: number }[] = [];
  const bouts = [s.champ.neige[0], s.champ.neige[s.champ.neige.length - 1]];
  for (const nom of s.secteur.lieux) {
    if (choisis.length >= (NB_LIEUX[s.mise.id] ?? 10)) break;
    const l = lieu3D(nom);
    const { u, v } = placeDans(relief.cadre, l.lat, l.lon);
    const points = parVue.map(({ app, boites, traits }) => {
      const m = app.monde(u, v, Math.max(0, altitudeEn(relief, u, v)));
      const p = app.projeter(m);
      if (p.x < 12 || p.x > L - 12 || p.y < hautLibre + 50 || p.y > basSources - 6 || boites.some((o) => contient(o, p))) return null;
      return app.cache([m[0], m[1] + 0.004, m[2]]) || traits.some((r) => croise({ x: p.x - 5, y: p.y - 5, w: 10, h: 10 }, r)) ? null : p;
    });
    if (points.includes(null)) continue;
    ctx.font = `900 18px ${POLICE}`;
    const chiffres = Math.max(...bouts.map((n) => ctx.measureText(ecrireNeige(neigeDuLieu(n, relief.cadre, l))).width));
    ctx.font = `700 14.5px ${POLICE}`;
    const w = Math.max(ctx.measureText(nom).width, chiffres) + 20;
    const decalage = DECALAGES.findIndex((_, d) =>
      parVue.every(({ boites, traits, points: autres }, i) => {
        const q = boite(points[i]!, w, d, L);
        const t = traitVers(q, points[i]!);
        return q.y > hautLibre && !boites.some((o) => touche(q, o) || croise(o, t)) && !autres.some((o) => contient(q, o)) && !traits.some((r) => croise(q, r));
      }),
    );
    if (decalage < 0) continue;
    choisis.push({ l, w, decalage });
    parVue.forEach((x, i) => {
      const q = boite(points[i]!, w, decalage, L);
      x.boites.push(q);
      x.traits.push(traitVers(q, points[i]!));
      x.points.push(points[i]!);
    });
  }
  return choisis;
}

/** `rang` : instant du champ (fractionnaire) ; `t` : secondes, pour les flocons ; `neige` : épaisseurs à cet instant ; `ratio` : pixels par point de l'affiche ; `vues` : toutes les vues de la vidéo. */
export function dessinerNeige3D(ctx: CanvasRenderingContext2D, s: Scene, vue: Vue3D, rang: number, t: number, neige: Float32Array, ratio: number, vues?: Vue3D[]): void {
  const { mise, secteur, montagne, champ } = s;
  const { L, H } = mise;
  const hab: Habillage = HABILLAGES[s.habillage];
  const nuit = s.habillage === 'marine';
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  const ciel = ctx.createLinearGradient(0, 0, 0, H);
  for (const [p, c] of nuit ? ([[0, '#0b152e'], [0.42, '#2a4a7c'], [0.6, '#18305c'], [1, '#0b152e']] as const) : ([[0, hab.mer], [0.42, '#c9dbe9'], [0.62, hab.mer], [1, hab.mer]] as const)) ciel.addColorStop(p, c);
  ctx.fillStyle = ciel;
  ctx.fillRect(0, 0, L, H);

  const grand = appareilPour(s, vue, ratio);
  ctx.drawImage(montagne.dessiner(grand, neige, s.rendu, s.palette.table, s.palette.paliers[s.palette.paliers.length - 1]), 0, 0, L, H);
  const app = appareilPour(s, vue);
  const cadre = montagne.relief.cadre;

  // Flocons et gouttes, là où le modèle en fait tomber à cet instant.
  const r = Math.max(0, Math.min(champ.t.length - 1, Math.ceil(rang)));
  for (const g of GOUTTES) {
    const mm = lire(champ.pluie[r], g.u, g.v, null);
    if (mm < 0.1 || g.seuil > Math.min(1, 0.15 + mm / 2.5)) continue;
    const alt = Math.max(0, altitudeEn(montagne.relief, g.u, g.v));
    const flocon = fractionNeige(lire(champ.t0[r], g.u, g.v, null) - GRADIENT * alt) > 0.5;
    const chute = 1 - ((t * (flocon ? 0.22 : 0.9) * g.vitesse + g.phase) % 1);
    const m = app.monde(g.u, g.v, alt);
    const p = app.projeter([m[0] + (flocon ? 0.006 * Math.sin(t * 2 + g.phase * 9) : 0), m[1] + chute * 0.13, m[2]]);
    ctx.globalAlpha = Math.min(1, chute * 5) * Math.min(1, (1 - chute) * 5) * 0.9;
    if (flocon) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 1.8 + g.taille * 2.2, 0, Math.PI * 2);
      ctx.fill();
      // Liseré bleuté : le flocon se voit aussi sur la neige et sur un ciel clair.
      ctx.strokeStyle = 'rgba(70,110,160,0.45)';
      ctx.lineWidth = 0.7;
      ctx.stroke();
    } else {
      ctx.strokeStyle = nuit ? '#7cc4ff' : '#2f7fd0';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - 1.5, p.y + 9);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;

  // Haut : signature, date, titre.
  const T = { x: mise.id === '9x16' ? 44 : 40, y: mise.id === '9x16' ? 96 : 30 };
  const largeurTexte = mise.id === '16x9' ? 780 : L - 2 * T.x;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  if (s.logo) {
    const h = 44;
    const l = (s.logo.naturalWidth / s.logo.naturalHeight) * h;
    ctx.drawImage(s.logo, T.x, T.y - 2, l, h);
  } else {
    ctx.font = `900 25px ${TITRE}`;
    ctx.fillStyle = nuit ? '#ff5a6e' : '#e00020';
    ctx.fillText('A', T.x, T.y + 20);
    const a = ctx.measureText('A').width;
    ctx.fillStyle = hab.signature;
    ctx.fillText('lertes-meteo.com', T.x + a, T.y + 20);
  }
  const avant = Math.floor(rang);
  const date = quand(champ.t[avant] + (champ.t[Math.min(champ.t.length - 1, avant + 1)] - champ.t[avant]) * (rang - avant));
  ctx.font = `800 19px ${POLICE}`;
  const [l1, l2] = [ctx.measureText('MER. 30 DÉC.').width + 26, ctx.measureText('23h00').width + 26];
  const x0 = L - T.x - l1 - l2;
  ctx.fillStyle = hab.date.fond;
  ctx.beginPath();
  ctx.roundRect(x0, T.y, l1 + l2, 40, 20);
  ctx.fill();
  ctx.fillStyle = hab.date.trait;
  ctx.fillRect(x0 + l1, T.y + 10, 1.5, 20);
  ctx.fillStyle = hab.date.texte;
  ctx.textAlign = 'center';
  ctx.fillText(date[0], x0 + l1 / 2 + 3, T.y + 21);
  ctx.fillText(date[1], x0 + l1 + l2 / 2 - 2, T.y + 21);
  ctx.textAlign = 'left';

  let y = T.y + 88;
  let droiteTitre = 0;
  ctx.font = `900 42px ${TITRE}`;
  let surligne = false;
  for (const ligne of lignesDe(ctx, s.titre, largeurTexte)) {
    let x = T.x;
    for (const m of ligne.split(/([[\]])/)) {
      if (m === '[' || m === ']') {
        surligne = m === '[';
        continue;
      }
      ctx.fillStyle = surligne ? (nuit ? '#8fd0ff' : '#1763b6') : hab.titre;
      ctx.fillText(m, x, y);
      x += ctx.measureText(m).width;
    }
    droiteTitre = Math.max(droiteTitre, x);
    y += 47;
  }
  ctx.font = `600 20px ${POLICE}`;
  ctx.fillStyle = hab.secondaire;
  for (const ligne of lignesDe(ctx, s.sousTitre, largeurTexte)) {
    ctx.fillText(ligne, T.x, y - 4);
    droiteTitre = Math.max(droiteTitre, T.x + ctx.measureText(ligne).width);
    y += 27;
  }
  // En largeur, le titre n'occupe que la gauche : les étiquettes peuvent monter à sa droite.
  const aGauche = mise.id === '16x9';
  const hautLibre = aGauche ? T.y + 48 : y + 4;
  const basTitre = y + 4;

  // Bas : légende et sources, sur un fondu qui les détache de la photo.
  const voile = (a: number) => (nuit ? `rgba(11,21,46,${a})` : `${hab.mer}${Math.round(a * 255).toString(16).padStart(2, '0')}`);
  const fonduBas = ctx.createLinearGradient(0, H - 190, 0, H);
  fonduBas.addColorStop(0, voile(0));
  fonduBas.addColorStop(0.7, voile(0.88));
  fonduBas.addColorStop(1, voile(0.96));
  ctx.fillStyle = fonduBas;
  ctx.fillRect(0, H - 190, L, 190);
  let bas = H - (mise.id === '9x16' ? 112 : 18);
  ctx.font = `500 13px ${POLICE}`;
  ctx.fillStyle = hab.source;
  for (const ligne of lignesDe(ctx, s.source, L - 2 * T.x).reverse()) {
    ctx.fillText(ligne, T.x, bas - 7);
    bas -= 17;
  }
  // Flèche du nord, couchée comme le terrain.
  const nord = { x: L - T.x - 20, y: bas - 34 };
  const [c, n] = [app.monde(0.5, 0.5, 0), app.monde(0.5, 0.42, 0)].map((p) => app.projeter(p));
  const angle = Math.atan2(n.y - c.y, n.x - c.x);
  ctx.save();
  ctx.translate(nord.x, nord.y);
  ctx.fillStyle = hab.date.fond;
  ctx.beginPath();
  ctx.arc(0, 0, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e00020';
  ctx.beginPath();
  ctx.moveTo(Math.cos(angle) * 34, Math.sin(angle) * 34);
  ctx.lineTo(Math.cos(angle + 0.36) * 21, Math.sin(angle + 0.36) * 21);
  ctx.lineTo(Math.cos(angle - 0.36) * 21, Math.sin(angle - 0.36) * 21);
  ctx.fill();
  ctx.fillStyle = hab.date.texte;
  ctx.font = `900 21px ${POLICE}`;
  ctx.textAlign = 'center';
  ctx.fillText('N', 0, 1.5);
  ctx.restore();
  ctx.font = `500 13px ${POLICE}`;
  const basSources = bas;
  /** Boîtes déjà prises : flèche, légende, puis étiquettes. */
  const poses: { x: number; y: number; w: number; h: number }[] = [{ x: nord.x - 30, y: nord.y - 34, w: 64, h: 66 }];
  if (aGauche) poses.push({ x: 0, y: 0, w: droiteTitre + 8, h: basTitre });
  if (s.rendu === 'epaisseur') {
    const { paliers, table } = s.palette;
    const lg = Math.min(520, L - 2 * T.x);
    bas -= 34;
    const d = ctx.createLinearGradient(T.x, 0, T.x + lg, 0);
    for (let i = 0; i <= 24; i++) {
      const o = Math.round((i / 24) * (table.length / 3 - 1)) * 3;
      d.addColorStop(i / 24, `rgb(${table[o]},${table[o + 1]},${table[o + 2]})`);
    }
    ctx.fillStyle = d;
    ctx.beginPath();
    ctx.roundRect(T.x, bas, lg, 12, 6);
    ctx.fill();
    ctx.font = `800 13.5px ${POLICE}`;
    ctx.fillStyle = hab.reperes;
    ctx.fillText('ÉPAISSEUR DE NEIGE (CM)', T.x, bas - 13);
    ctx.textAlign = 'center';
    let fin = -99;
    for (const v of paliers) {
      const x = T.x + (v / paliers[paliers.length - 1]) * lg;
      if (x - fin < 26) continue;
      ctx.fillText(String(v), x, bas + 23);
      fin = x;
    }
    ctx.textAlign = 'left';
    bas -= 26;
    poses.push({ x: T.x, y: bas, w: lg, h: basSources - bas });
  }

  // Lieux : point, trait et étiquette ; places choisies une fois pour toutes les vues d'une vidéo, sinon elles sauteraient pendant la rotation.
  for (const { l, w, decalage } of placerEtiquettes(ctx, s, vues ?? [vue], poses, hautLibre, basSources)) {
    const { u, v } = placeDans(cadre, l.lat, l.lon);
    const p = app.projeter(app.monde(u, v, Math.max(0, altitudeEn(montagne.relief, u, v))));
    const nom = l.nom;
    const texte = ecrireNeige(neigeDuLieu(neige, cadre, l));
    const place = boite(p, w, decalage, L);
    const h = place.h;
    const xt = Math.max(place.x + 12, Math.min(place.x + w - 12, p.x));
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(xt, place.y + h);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    ctx.fillStyle = l.genre === 'ski' ? '#ffd23f' : '#ffffff';
    ctx.strokeStyle = '#0b152e';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 4.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(11,21,46,0.88)';
    ctx.beginPath();
    ctx.roundRect(place.x, place.y, w, h, 10);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.font = `700 14.5px ${POLICE}`;
    ctx.fillStyle = l.genre === 'ski' ? '#ffd23f' : '#d6e2f5';
    ctx.fillText(nom, place.x + w / 2, place.y + 15);
    ctx.font = `900 18px ${POLICE}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(texte, place.x + w / 2, place.y + 33);
    ctx.textAlign = 'left';
  }
}
