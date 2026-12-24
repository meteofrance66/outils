import type { Habillage, IdFormat, Mise } from './affiche-style';
import { contraste } from './affiche-controle';
import { rvbTemperature } from './palette-affiche';
import { casesClimat, type CaseClimat, type FicheClimat, type TonClimat } from './fiche-climat';

/** Affiche « Fiche climat d'une ville », dessinée sur un canevas : fixe (t au bout) ou en train de se remplir (vidéo, GIF). */
const POLICE = "'Inter Meteo', Inter, 'Segoe UI', system-ui, Arial, sans-serif";
const TITRE = `'Montserrat Meteo', ${POLICE}`;
export const POLICES_FICHE = [`900 40px 'Montserrat Meteo'`, ...[500, 600, 700, 800, 900].map((g) => `${g} 18px 'Inter Meteo'`)];
/** Durée de la vidéo (s), et instant où tout est affiché. */
export const DUREE_FICHE = 9;
export const FIN_FICHE = 6;

const TONS: Record<Exclude<TonClimat, 'temperature'>, string> = { pluie: '#1f66b8', soleil: '#f4b41c', gel: '#0e7490', chaleur: '#d23c2a', vent: '#5b6472' };
const MOIS_COURTS = ['janv.', 'févr.', 'mars', 'avril', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

interface Bloc { x: number; y: number; w: number; h: number }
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

export interface TextesFiche { titre: string; sous: string; source: string; logo: HTMLImageElement | null }

const hex = (c: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) as [number, number, number];
const css = (c: readonly number[]) => `rgb(${c.map(Math.round).join(',')})`;
/** Encre lisible sur une couleur. */
export const encreSur = (c: readonly number[]) => (contraste([255, 255, 255], c) >= 4 ? '#ffffff' : '#202020');
export const couleurTon = (ton: TonClimat, f: FicheClimat): [number, number, number] => (ton === 'temperature' ? (rvbTemperature(f.an.tm)) : hex(TONS[ton]));
/** Avancement d'un élément qui apparaît à `debut` et met `duree` secondes, avec un arrêt en douceur. */
const avance = (t: number, debut: number, duree: number) => 1 - (1 - Math.max(0, Math.min(1, (t - debut) / duree))) ** 3;

export function dessinerFiche(ctx: CanvasRenderingContext2D, f: FicheClimat, mise: Mise, hab: Habillage, textes: TextesFiche, ratio: number, t = Infinity): void {
  const plan = PLANS[mise.id === 'print' ? '4x5' : mise.id];
  const { L, H } = mise;
  const sombre = hab.id === 'marine';
  const carte = sombre ? '#16244a' : '#ffffff';
  const bord = sombre ? 'rgba(255,255,255,0.14)' : hab.date.trait;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.globalAlpha = 1;
  ctx.fillStyle = hab.mer;
  ctx.fillRect(0, 0, L, H);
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

  // Marque, pastille, titre et sous-titre.
  const { x: X, y: Y, w: W } = plan.haut;
  if (textes.logo) ctx.drawImage(textes.logo, X, Y - 4, (textes.logo.naturalWidth / textes.logo.naturalHeight) * 44, 44);
  else {
    ecrire('A', X, Y + 28, 25, 900, '#e00020');
    const a = ctx.measureText('A').width;
    ecrire('lertes-meteo.com', X + a, Y + 28, 25, 900, hab.signature);
  }
  const pastille = 'NORMALES 1991-2020';
  const tp = mise.id === '16x9' ? 13 : 15;
  ctx.font = `800 ${tp}px ${POLICE}`;
  const lp = ctx.measureText(pastille).width + 2 * tp;
  if (mise.id !== '16x9' || !textes.logo) {
    boite({ x: X + W - lp, y: Y + 3, w: lp, h: 34 }, hab.date.fond, hab.date.trait, 17);
    ecrire(pastille, X + W - lp / 2, Y + 20 + tp * 0.36, tp, 800, hab.date.texte, lp - 16, 'center');
  }
  let taille = plan.haut.titre;
  const maj = textes.titre.toLocaleUpperCase('fr-FR');
  const blocs = () => maj.split('\n').flatMap((s) => lignes(s, W));
  ctx.font = `900 ${taille}px ${TITRE}`;
  let l = blocs();
  while (taille > 24 && (l.length > 2 || l.some((s) => ctx.measureText(s).width > W))) {
    taille -= 2;
    ctx.font = `900 ${taille}px ${TITRE}`;
    l = blocs();
  }
  let y = Y + 50 + taille;
  l.forEach((s) => {
    ecrire(s, X, y, taille, 900, hab.titre, W, 'left', TITRE);
    y += taille * 1.12;
  });
  ctx.font = `600 ${plan.haut.sous}px ${POLICE}`;
  const limite = plan.annee.y - 10;
  y += plan.haut.sous - taille * 0.75;
  for (const s of lignes(textes.sous, W)) {
    if (y > limite) break;
    ecrire(s, X, y, plan.haut.sous, 600, hab.secondaire, W);
    y += plan.haut.sous * 1.3;
  }

  const cases = casesClimat(f);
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
      const fond = couleurTon(c.ton, f);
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
  rangee(cases.annee, plan.annee, plan.annee.col, 0.2, false);
  rangee(cases.jours, plan.jours, plan.jours.col, 3.6, false);
  rangee(cases.records, plan.records, mise.id === '9x16' && cases.records.length === 4 ? 2 : cases.records.length, 4.5, true);

  // Graphique : maxi et mini moyennes de chaque mois en haut, pluie en bas.
  const g = plan.graphe;
  boite(g, carte, bord);
  const pasX = (g.w - 24) / 12;
  const hPluie = g.h * 0.27;
  const yMois = g.y + g.h - 13;
  const basPluie = yMois - 19;
  const yTitrePluie = basPluie - hPluie - 13;
  const [hautT, basT] = [g.y + 58, yTitrePluie - 40];
  const t1 = Math.max(...f.mois.map((m) => m.tx));
  const t0 = Math.min(...f.mois.map((m) => m.tn));
  const yT = (v: number) => basT - ((v - t0) / Math.max(1, t1 - t0)) * (basT - hautT);
  const pMax = Math.max(1, ...f.mois.map((m) => m.rr));
  ecrire('Températures (°C) : l’après-midi et la nuit', g.x + 14, g.y + 25, 16, 800, hab.titre, g.w - 28);
  ecrire('Pluie (mm)', g.x + 14, yTitrePluie, 16, 800, hab.titre);
  ctx.strokeStyle = bord;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(g.x + 12, basPluie);
  ctx.lineTo(g.x + g.w - 12, basPluie);
  // Ligne du 0°C quand il gèle en moyenne.
  if (t0 < 0 && t1 > 0) {
    ctx.moveTo(g.x + 12, yT(0));
    ctx.lineTo(g.x + g.w - 12, yT(0));
  }
  ctx.stroke();
  f.mois.forEach((m, i) => {
    const cx = g.x + 12 + pasX * (i + 0.5);
    const a = avance(t, 1.1 + i * 0.17, 0.6);
    ecrire(MOIS_COURTS[i], cx, yMois, 15, 700, hab.secondaire, pasX - 4, 'center');
    if (a <= 0) return;
    const large = Math.min(30, pasX * 0.52);
    const [bas, haut] = [yT(m.tn), yT(m.tx)];
    const sommet = bas - Math.max(large * 0.6, (bas - haut) * a);
    const d = ctx.createLinearGradient(0, bas, 0, haut);
    for (let k = 0; k <= 6; k++) d.addColorStop(k / 6, css(rvbTemperature(m.tn + ((m.tx - m.tn) * k) / 6)));
    ctx.beginPath();
    ctx.roundRect(cx - large / 2, sommet, large, bas - sommet, large / 2);
    ctx.fillStyle = d;
    ctx.fill();
    ctx.strokeStyle = sombre ? 'rgba(255,255,255,0.35)' : 'rgba(32,32,32,0.28)';
    ctx.lineWidth = 1;
    ctx.stroke();
    const hp = (m.rr / pMax) * (hPluie - 18) * a;
    ctx.beginPath();
    ctx.roundRect(cx - pasX * 0.36, basPluie - hp, pasX * 0.72, hp, [5, 5, 0, 0]);
    ctx.fillStyle = sombre ? '#4f9be6' : TONS.pluie;
    ctx.fill();
    ctx.globalAlpha = a;
    ecrire(`${entier(m.tx)}°`, cx, sommet - 7, 18, 800, hab.titre, pasX, 'center');
    ecrire(`${entier(m.tn)}°`, cx, bas + 19, 18, 800, sombre ? '#a9cdf5' : '#1d4f9c', pasX, 'center');
    ecrire(String(Math.round(m.rr)), cx, basPluie - hp - 5, 16, 800, sombre ? '#a9cdf5' : '#174f91', pasX, 'center');
    ctx.globalAlpha = 1;
  });

  ctx.font = `500 13.5px ${POLICE}`;
  const pied = lignes(textes.source, plan.pied.w);
  pied.forEach((s, i) => ecrire(s, plan.pied.x, H - plan.pied.bas - (pied.length - 1 - i) * 17, 13.5, 500, hab.source, plan.pied.w));
}
const entier = (v: number) => String(Math.round(v) || 0).replace('-', '−');
