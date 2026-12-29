import type { Habillage, Mise } from './affiche-style';
import { avance, dessinerCadre, type Bloc, type Outils, type TextesFiche } from './affiche-fiche';
import type { FondBulletin } from './bulletin-neige-dessin';
import { CARTES_CIEL } from './ciel-gris-dessin';
import { bilanEpoque, CADRES_EPOQUE, casesEpoque, couleurEpoque, echelleEpoque, valeurEpoque, type CarteEpoque, type ChoixEpoque } from './el-nino-epoque';
import { ajusterVue, versEcran, versMonde, type Vue } from './projection-france';
import { anneesEpisode, casesElNino, ecart, episodes, jourHiver, NOMS_EVENEMENTS, nomHiver, nomSaisonProba, phraseEvenement, type CarteSst, type DonneesElNino, type EvenementHiver, type HiversElNino, type LigneHiver, type VueElNino, type ZoneHiver } from './el-nino';

/**
 * Dessin de l'affiche El Niño, en trois vues : carte de l'écart de température de la mer dans le Pacifique (zone Niño 3.4 encadrée),
 * prévision de la NOAA saison par saison (colonnes La Niña, neutre, El Niño) et indice RONI depuis 1950 (pics des grands épisodes).
 * Animé : la carte se dévoile d'ouest en est, les colonnes montent l'une après l'autre, la courbe avance dans le temps ; l'image fixe montre tout.
 */
type Ctx = CanvasRenderingContext2D;
const POLICE = "'Inter Meteo', Inter, sans-serif";
const ROUGE = '#d23c2a';
const BLEU = '#2b6cb0';
const GRIS = '#cbd5e1';

/** Écart de température (°C) : bleus en dessous de la normale, rouges au-dessus. */
const PALETTE: [number, [number, number, number]][] = [
  [-4, [5, 48, 97]], [-3, [33, 102, 172]], [-2, [67, 147, 195]], [-1, [146, 197, 222]], [-0.5, [209, 229, 240]], [0, [247, 247, 247]],
  [0.5, [253, 219, 199]], [1, [244, 165, 130]], [2, [214, 96, 77]], [3, [178, 24, 43]], [4, [103, 0, 31]], [6, [55, 0, 15]],
];
export function couleurEcart(a: number): [number, number, number] {
  if (a <= PALETTE[0][0]) return PALETTE[0][1];
  for (let k = 1; k < PALETTE.length; k++) {
    const [v1, c1] = PALETTE[k];
    if (a <= v1) {
      const [v0, c0] = PALETTE[k - 1];
      const f = (a - v0) / (v1 - v0);
      return [0, 1, 2].map((i) => c0[i] + (c1[i] - c0[i]) * f) as [number, number, number];
    }
  }
  return PALETTE[PALETTE.length - 1][1];
}

/** Image de la carte, trois fois plus fine que la grille : écart lissé sur la mer, côtes lissées par le masque des terres. */
function imageCarte(c: CarteSst, terre: [number, number, number]): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const F = 3;
  const [W, H] = [(c.nLon - 1) * F + 1, (c.nLat - 1) * F + 1];
  const toile = document.createElement('canvas');
  toile.width = W;
  toile.height = H;
  const ctx = toile.getContext('2d');
  if (!ctx) return null;
  const img = ctx.createImageData(W, H);
  for (let y = 0; y < H; y++) {
    const fi = y / F;
    const i = Math.min(c.nLat - 2, Math.floor(fi));
    const a = fi - i;
    for (let x = 0; x < W; x++) {
      const fj = x / F;
      const j = Math.min(c.nLon - 2, Math.floor(fj));
      const b = fj - j;
      let somme = 0;
      let poids = 0;
      let mer = 0;
      for (const [di, dj, w] of [[0, 0, (1 - a) * (1 - b)], [0, 1, (1 - a) * b], [1, 0, a * (1 - b)], [1, 1, a * b]] as const) {
        const v = c.v[(i + di) * c.nLon + j + dj];
        if (v == null) continue;
        somme += v * w;
        poids += w;
        mer += w;
      }
      const k = (y * W + x) * 4;
      const coul = mer >= 0.5 && poids > 0 ? couleurEcart(somme / poids / 10) : terre;
      img.data[k] = coul[0];
      img.data[k + 1] = coul[1];
      img.data[k + 2] = coul[2];
      img.data[k + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return toile;
}

const LIEUX: [string, number, number, CanvasTextAlign][] = [
  ['Australie', -24, 136, 'center'], ['Hawaï', 20.5, 203, 'left'], ['Mexique', 23, 256, 'center'], ['Pérou', -10, 288, 'right'], ['Équateur', 0, 132, 'left'],
];

/** Carte de l'époque à dessiner : le choix, ses données, le fond de France et la zone. */
export interface EpoqueADessiner { choix: ChoixEpoque; carte: CarteEpoque; fond: FondBulletin; zone: ZoneHiver; ligne: LigneHiver | null }

export function dessinateurElNino(d: DonneesElNino, vue: VueElNino, hivers: HiversElNino | null = null, epoque: EpoqueADessiner | null = null) {
  const images = new Map<string, HTMLCanvasElement | null>();
  const eps = episodes(d.roni);

  function carte(o: Outils, g: Bloc) {
    const { ctx, t, sombre, ecrire, boite } = o;
    const c = d.carte;
    if (!c) {
      ecrire('Carte de la mer momentanément indisponible', g.x + g.w / 2, g.y + g.h / 2, 18, 700, sombre ? '#ffffff' : '#475569', g.w - 40, 'center');
      return;
    }
    const cle = sombre ? 'sombre' : 'clair';
    if (!images.has(cle)) images.set(cle, imageCarte(c, sombre ? [43, 58, 99] : [214, 210, 200]));
    const image = images.get(cle);
    const [ouest, est, nord, sud] = [c.ouest, c.ouest + (c.nLon - 1) * c.pas, c.nord, c.nord - (c.nLat - 1) * c.pas];
    const legende = 58;
    const h = Math.min(g.h - legende - 8, (g.w * (nord - sud)) / (est - ouest));
    const w = (h * (est - ouest)) / (nord - sud);
    const x0 = g.x + (g.w - w) / 2;
    const y0 = g.y + Math.max(0, (g.h - legende - h) / 2);
    const ecran = (lat: number, lon: number) => ({ x: x0 + ((lon - ouest) / (est - ouest)) * w, y: y0 + ((nord - lat) / (nord - sud)) * h });

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x0, y0, w, h, 10);
    ctx.clip();
    ctx.fillStyle = sombre ? '#2b3a63' : '#d6d2c8';
    ctx.fillRect(x0, y0, w, h);
    // La carte se dévoile d'ouest en est.
    const a = Number.isFinite(t) ? avance(t, 0.3, 2.2) : 1;
    if (image) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(x0, y0, w * a, h);
      ctx.clip();
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(image, x0, y0, w, h);
      ctx.restore();
    }
    // Équateur et tropiques.
    ctx.setLineDash([4, 5]);
    ctx.strokeStyle = sombre ? 'rgba(255,255,255,0.45)' : 'rgba(30,41,59,0.4)';
    ctx.lineWidth = 1;
    const eq = ecran(0, ouest).y;
    ctx.beginPath();
    ctx.moveTo(x0, eq);
    ctx.lineTo(x0 + w, eq);
    ctx.stroke();
    ctx.setLineDash([]);
    for (const [nom, lat, lon, al] of LIEUX) {
      const e = ecran(lat, lon);
      ctx.save();
      if (nom === 'Hawaï') {
        ctx.beginPath();
        ctx.arc(e.x - 5, e.y, 3, 0, 2 * Math.PI);
        ctx.fillStyle = '#1f2937';
        ctx.fill();
      }
      ctx.font = `700 12px ${POLICE}`;
      ctx.textAlign = al;
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.strokeText(nom, e.x, e.y - 4);
      ctx.fillStyle = '#1f2937';
      ctx.fillText(nom, e.x, e.y - 4);
      ctx.restore();
    }
    ctx.restore();

    // Zone Niño 3.4 (5°S-5°N, 170°W-120°W), encadrée puis nommée.
    const ab = Number.isFinite(t) ? avance(t, 2.4, 0.6) : 1;
    if (ab > 0) {
      const [p1, p2] = [ecran(5, 190), ecran(-5, 240)];
      ctx.save();
      ctx.globalAlpha = ab;
      ctx.setLineDash([7, 5]);
      ctx.lineDashOffset = Number.isFinite(t) ? -t * 12 : 0;
      for (const [coul, l] of [['#ffffff', 4], ['#111827', 2]] as const) {
        ctx.strokeStyle = coul;
        ctx.lineWidth = l;
        ctx.strokeRect(p1.x, p1.y, p2.x - p1.x, p2.y - p1.y);
      }
      ctx.setLineDash([]);
      const s = d.semaines.at(-1);
      const titre = 'Zone Niño 3.4';
      const detail = s ? `${ecart(s.nino34)} au-dessus de la normale` : '5°S à 5°N, 170°O à 120°O';
      ctx.font = `600 12.5px ${POLICE}`;
      const lw = Math.max(ctx.measureText(detail).width, 100) + 24;
      const bx = Math.min(x0 + w - lw - 6, Math.max(x0 + 6, (p1.x + p2.x) / 2 - lw / 2));
      const by = Math.max(y0 + 6, p1.y - 52);
      boite({ x: bx, y: by + (1 - ab) * 6, w: lw, h: 44 }, sombre ? 'rgba(11,21,46,0.92)' : 'rgba(255,255,255,0.96)', ROUGE, 9);
      ctx.fillStyle = ROUGE;
      ctx.fillRect(bx, by + (1 - ab) * 6 + 6, 4, 32);
      ecrire(titre, bx + 12, by + (1 - ab) * 6 + 19, 15, 800, sombre ? '#ffffff' : '#111827', lw - 18);
      ecrire(detail, bx + 12, by + (1 - ab) * 6 + 36, 12.5, 600, sombre ? '#dbe4f3' : '#475569', lw - 18);
      ctx.restore();
    }
    ctx.beginPath();
    ctx.roundRect(x0, y0, w, h, 10);
    ctx.strokeStyle = o.bord;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Barre des couleurs.
    const al = Number.isFinite(t) ? avance(t, 0.5, 0.6) : 1;
    ctx.save();
    ctx.globalAlpha = al;
    const ly = y0 + h + 14;
    const lx = x0 + 70;
    const lw = w - 140;
    for (let k = 0; k < lw; k++) {
      const v = -4 + (8 * k) / lw;
      const [r, gg, bb] = couleurEcart(v);
      ctx.fillStyle = `rgb(${r},${gg},${bb})`;
      ctx.fillRect(lx + k, ly, 1.5, 12);
    }
    ctx.strokeStyle = sombre ? 'rgba(255,255,255,0.4)' : 'rgba(0,0,0,0.25)';
    ctx.strokeRect(lx, ly, lw, 12);
    const encre = sombre ? '#ffffff' : '#202020';
    for (const v of [-4, -2, 0, 2, 4]) ecrire(v === 0 ? '0' : `${v > 0 ? '+' : '−'}${Math.abs(v)}`, lx + ((v + 4) / 8) * lw, ly + 28, 12, 700, encre, 40, 'center');
    ecrire('Plus froid', lx - 8, ly + 11, 12, 700, BLEU, 64, 'right');
    ecrire('Plus chaud', lx + lw + 8, ly + 11, 12, 700, ROUGE, 70, 'left');
    ecrire('°C d’écart à la normale', lx + lw / 2, ly + 44, 11.5, 600, sombre ? '#dbe4f3' : '#64748b', 200, 'center');
    ctx.restore();
  }

  function prevision(o: Outils, g: Bloc) {
    const { ctx, t, sombre, ecrire } = o;
    const p = d.probas;
    if (!p.length) {
      ecrire('Prévision de la NOAA momentanément indisponible', g.x + g.w / 2, g.y + g.h / 2, 18, 700, sombre ? '#ffffff' : '#475569', g.w - 40, 'center');
      return;
    }
    const encre = sombre ? '#ffffff' : '#202020';
    const doux = sombre ? '#dbe4f3' : '#64748b';
    // Légende en haut.
    const legende: [string, string][] = [['El Niño', ROUGE], ['Neutre', GRIS], ['La Niña', BLEU]];
    let lx = g.x + 8;
    for (const [nom, coul] of legende) {
      ctx.fillStyle = coul;
      ctx.beginPath();
      ctx.roundRect(lx, g.y + 6, 16, 14, 3);
      ctx.fill();
      ctx.font = `700 13.5px ${POLICE}`;
      ecrire(nom, lx + 22, g.y + 18, 13.5, 700, encre);
      lx += 22 + ctx.measureText(nom).width + 22;
    }
    const haut = g.y + 36;
    const bas = g.y + g.h - 46;
    const hc = bas - haut;
    const gauche = g.x + 34;
    const pas = (g.x + g.w - gauche) / p.length;
    const lc = Math.min(54, pas * 0.68);
    // Graduations : 0, 50 et 100 %.
    for (const v of [0, 50, 100]) {
      const y = bas - (v / 100) * hc;
      ctx.strokeStyle = sombre ? 'rgba(255,255,255,0.18)' : 'rgba(15,23,42,0.12)';
      ctx.setLineDash(v === 50 ? [5, 4] : []);
      ctx.beginPath();
      ctx.moveTo(gauche - 4, y);
      ctx.lineTo(g.x + g.w, y);
      ctx.stroke();
      ctx.setLineDash([]);
      ecrire(`${v}\u00a0%`, gauche - 8, y + 4, 11.5, 700, doux, 34, 'right');
    }
    p.forEach((s, i) => {
      const a = Number.isFinite(t) ? avance(t, 0.4 + i * 0.28, 0.7) : 1;
      const x = gauche + i * pas + (pas - lc) / 2;
      let y = bas;
      for (const [v, coul, clair] of [[s.nina, BLEU, true], [s.neutre, GRIS, false], [s.nino, ROUGE, true]] as const) {
        const hh = (v / 100) * hc * a;
        if (hh <= 0) continue;
        ctx.fillStyle = coul;
        ctx.fillRect(x, y - hh, lc, hh);
        if (v >= 12 && a > 0.8) ecrire(`${v}`, x + lc / 2, y - hh / 2 + 5, 14, 800, clair ? '#ffffff' : '#334155', lc - 4, 'center');
        y -= hh;
      }
      const n = nomSaisonProba(s);
      ecrire(n.mois, x + lc / 2, bas + 18, 12, 700, encre, pas - 2, 'center');
      ecrire(n.annee, x + lc / 2, bas + 34, 11, 600, doux, pas - 2, 'center');
    });
  }

  function histoire(o: Outils, g: Bloc) {
    const { ctx, t, sombre, ecrire } = o;
    const r = d.roni;
    if (r.length < 24) {
      ecrire('Indice RONI momentanément indisponible', g.x + g.w / 2, g.y + g.h / 2, 18, 700, sombre ? '#ffffff' : '#475569', g.w - 40, 'center');
      return;
    }
    const encre = sombre ? '#ffffff' : '#202020';
    const doux = sombre ? '#dbe4f3' : '#64748b';
    const vmax = Math.max(3, Math.ceil(Math.max(...r.map((s) => s.v)) * 2) / 2 + 0.5);
    const vmin = Math.min(-2.5, Math.floor(Math.min(...r.map((s) => s.v)) * 2) / 2);
    const gauche = g.x + 40;
    const droite = g.x + g.w - 8;
    const haut = g.y + 34;
    const bas = g.y + g.h - 26;
    const X = (k: number) => gauche + (k / (r.length - 1)) * (droite - gauche);
    const Y = (v: number) => haut + ((vmax - v) / (vmax - vmin)) * (bas - haut);
    // Repères : 0, ±0,5 (seuils) et graduations.
    for (let v = Math.ceil(vmin); v <= vmax; v++) {
      ctx.strokeStyle = sombre ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.08)';
      ctx.beginPath();
      ctx.moveTo(gauche, Y(v));
      ctx.lineTo(droite, Y(v));
      ctx.stroke();
      ecrire(v === 0 ? '0' : `${v > 0 ? '+' : '−'}${Math.abs(v)}`, gauche - 8, Y(v) + 4, 11.5, 700, doux, 34, 'right');
    }
    ctx.setLineDash([5, 4]);
    for (const [v, coul] of [[0.5, ROUGE], [-0.5, BLEU]] as const) {
      ctx.strokeStyle = coul;
      ctx.globalAlpha = 0.6;
      ctx.beginPath();
      ctx.moveTo(gauche, Y(v));
      ctx.lineTo(droite, Y(v));
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.setLineDash([]);
    const halo = (s: string, x: number, y: number, coul: string, al: CanvasTextAlign = 'left', graisse = 800, taille = 12) => {
      ctx.save();
      ctx.font = `${graisse} ${taille}px ${POLICE}`;
      ctx.textAlign = al;
      ctx.lineWidth = 3.5;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = sombre ? 'rgba(11,21,46,0.9)' : 'rgba(255,255,255,0.92)';
      ctx.strokeText(s, x, y);
      ctx.fillStyle = coul;
      ctx.fillText(s, x, y);
      ctx.restore();
    };
    // Années.
    r.forEach((s, k) => {
      if (s.saison === 'DJF' && s.annee % 10 === 0) ecrire(String(s.annee), X(k), bas + 18, 12, 700, doux, 50, 'center');
    });
    // La courbe avance dans le temps.
    const a = Number.isFinite(t) ? avance(t, 0.3, 4.4) : 1;
    const n = Math.max(2, Math.round(a * r.length));
    ctx.save();
    ctx.beginPath();
    ctx.rect(gauche, haut - 40, X(n - 1) - gauche + 1, bas - haut + 80);
    ctx.clip();
    for (const [signe, coul] of [[1, ROUGE], [-1, BLEU]] as const) {
      ctx.beginPath();
      ctx.moveTo(X(0), Y(0));
      r.forEach((s, k) => ctx.lineTo(X(k), Y(signe > 0 ? Math.max(0, s.v) : Math.min(0, s.v))));
      ctx.lineTo(X(r.length - 1), Y(0));
      ctx.closePath();
      ctx.fillStyle = coul;
      ctx.globalAlpha = 0.85;
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.restore();
    ctx.strokeStyle = sombre ? 'rgba(255,255,255,0.5)' : 'rgba(15,23,42,0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(gauche, Y(0));
    ctx.lineTo(droite, Y(0));
    ctx.stroke();
    halo('El Niño', gauche + 6, Y(0.5) - 6, ROUGE);
    halo('La Niña', gauche + 6, Y(-0.5) + 16, BLEU);
    // Pics des plus grands El Niño, et l'épisode en cours ; une étiquette trop près de la précédente monte d'un cran.
    const grands = eps.filter((e) => e.type === 'El Niño' && (e.enCours || e.pic >= 2)).sort((x, y) => x.iPic - y.iPic);
    const posees: { x0: number; x1: number; y: number }[] = [];
    for (const e of grands) {
      const x = X(e.iPic);
      const y = Y(e.pic);
      const nom = e.enCours ? 'Aujourd’hui' : anneesEpisode(e, r);
      ctx.font = `800 12.5px ${POLICE}`;
      const lw = Math.max(ctx.measureText(nom).width, 50) + 8;
      const al: CanvasTextAlign = x > droite - lw / 2 ? 'right' : 'center';
      const x0 = al === 'right' ? x - lw : x - lw / 2;
      let ly = y - 22;
      while (posees.some((p) => p.x1 > x0 && p.x0 < x0 + lw && Math.abs(p.y - ly) < 30)) ly -= 30;
      posees.push({ x0, x1: x0 + lw, y: ly });
      if (e.iPic > n - 1) continue;
      if (ly < y - 22) {
        ctx.strokeStyle = sombre ? 'rgba(255,255,255,0.5)' : 'rgba(15,23,42,0.4)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, y - 4);
        ctx.lineTo(x, ly + 12);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(x, y, e.enCours ? 5 : 3.5, 0, 2 * Math.PI);
      ctx.fillStyle = e.enCours ? '#111827' : ROUGE;
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      halo(nom, al === 'right' ? x : x, ly, encre, al, 800, 12.5);
      halo(ecart(e.pic, 2), x, ly + 14, e.enCours ? encre : ROUGE, al, 700, 11.5);
    }
  }

  /** Hivers des grands El Niño : une ligne par hiver, écart de température, pluie en % de la normale, jours de gel face à la normale. */
  function hiversVue(o: Outils, g: Bloc) {
    const { ctx, t, sombre, ecrire } = o;
    const encre = sombre ? '#ffffff' : '#202020';
    const doux = sombre ? '#dbe4f3' : '#64748b';
    const lignes = hivers?.lignes ?? [];
    if (!lignes.length) {
      ecrire('Relevés des hivers en cours de chargement ou indisponibles', g.x + g.w / 2, g.y + g.h / 2, 18, 700, doux, g.w - 40, 'center');
      return;
    }
    const multi = hivers!.zone !== 'po';
    const colHiver = g.w * 0.28;
    const colW = (g.w - colHiver) / 3;
    const cx = [g.x + colHiver, g.x + colHiver + colW, g.x + colHiver + 2 * colW];
    const entete = 30;
    ['Température', 'Pluie', 'Jours de gel'].forEach((nom, i) => ecrire(nom, cx[i] + colW / 2, g.y + 18, 14, 800, encre, colW - 8, 'center'));
    ecrire('par rapport à la normale 1991-2020', g.x, g.y + 18, 12, 600, doux, colHiver - 8);
    const hl = Math.min(118, (g.h - entete - 10) / lignes.length);
    lignes.forEach((l, i) => {
      const a = Number.isFinite(t) ? avance(t, 0.4 + i * 0.45, 0.8) : 1;
      if (a <= 0) return;
      const y = g.y + entete + i * hl;
      ctx.save();
      ctx.globalAlpha = Math.min(1, a * 1.5);
      // Fond de ligne, plus marqué pour l'hiver en cours.
      ctx.beginPath();
      ctx.roundRect(g.x, y + 4, g.w, hl - 8, 10);
      ctx.fillStyle = l.enCours ? (sombre ? 'rgba(210,60,42,0.22)' : 'rgba(210,60,42,0.08)') : sombre ? 'rgba(255,255,255,0.05)' : 'rgba(15,23,42,0.035)';
      ctx.fill();
      const ym = y + hl / 2;
      ecrire(nomHiver(l), g.x + 12, ym - 14, 19, 900, encre, colHiver - 20);
      ecrire(l.enCours ? `en cours${hivers!.finEnCours != null ? ` (au ${jourHiver(hivers!.finEnCours)})` : ''}` : `El Niño ${ecart(l.pic, 2)}`, g.x + 12, ym + 4, 12.5, 700, l.enCours ? ROUGE : doux, colHiver - 20);
      const marquant = l.froid ? `le plus froid : ${l.froid.v.toFixed(1).replace('.', ',').replace('-', '−')}°C${multi ? ` à ${l.froid.nom}` : ''}, ${jourHiver(l.froid.jour)}` : '';
      if (marquant) ecrire(marquant, g.x + 12, ym + 21, 11.5, 600, doux, colHiver - 16);
      // Température : barre de part et d'autre de 0 (±2°C).
      const bw = colW - 24;
      const x0 = cx[0] + 12 + bw / 2;
      const dt = Math.max(-2, Math.min(2, l.ecartTm)) * a;
      ctx.fillStyle = sombre ? 'rgba(255,255,255,0.15)' : 'rgba(15,23,42,0.1)';
      ctx.fillRect(cx[0] + 12, ym + 8, bw, 2);
      ctx.fillStyle = l.ecartTm >= 0 ? ROUGE : BLEU;
      const lb = (dt / 2) * (bw / 2);
      ctx.beginPath();
      ctx.roundRect(Math.min(x0, x0 + lb), ym + 3, Math.abs(lb), 12, 4);
      ctx.fill();
      ctx.fillStyle = encre;
      ctx.fillRect(x0 - 1, ym, 2, 18);
      ecrire(ecart(l.ecartTm), x0, ym - 8, 18, 800, l.ecartTm >= 0 ? ROUGE : BLEU, bw, 'center');
      // Pluie : de 0 à 200 % de la normale, trait à 100 %.
      const px = cx[1] + 12;
      const pr = Math.min(2, l.pluiePct / 100) * a;
      ctx.fillStyle = sombre ? 'rgba(255,255,255,0.15)' : 'rgba(15,23,42,0.1)';
      ctx.fillRect(px, ym + 8, bw, 2);
      ctx.fillStyle = l.pluiePct >= 100 ? '#1f66b8' : '#b7791f';
      ctx.beginPath();
      ctx.roundRect(px, ym + 3, (pr / 2) * bw, 12, 4);
      ctx.fill();
      ctx.fillStyle = encre;
      ctx.fillRect(px + bw / 2 - 1, ym, 2, 18);
      ecrire(`${l.pluiePct}\u00a0%`, px + bw / 2, ym - 8, 18, 800, l.pluiePct >= 100 ? '#1f66b8' : '#b7791f', bw, 'center');
      // Gel : nombre de jours, la normale en dessous.
      const gx = cx[2] + colW / 2;
      ecrire(`${Math.round(l.gel * Math.min(1, a))} j`, gx, ym + 2, 22, 900, l.gel > l.gelNormal ? BLEU : encre, colW - 10, 'center');
      ecrire(`normale : ${l.gelNormal} j`, gx, ym + 20, 12, 600, doux, colW - 10, 'center');
      ctx.restore();
    });
  }

  /** Épisodes marquants des hivers des grands El Niño : pour chaque hiver, froid, douceur, grosse pluie ou suite sans pluie. */
  function episodesVue(o: Outils, g: Bloc) {
    const { ctx, t, sombre, ecrire } = o;
    const encre = sombre ? '#ffffff' : '#202020';
    const doux = sombre ? '#dbe4f3' : '#64748b';
    const lignes = hivers?.lignes ?? [];
    if (!lignes.length) {
      ecrire('Relevés des hivers en cours de chargement ou indisponibles', g.x + g.w / 2, g.y + g.h / 2, 18, 700, doux, g.w - 40, 'center');
      return;
    }
    const multi = hivers!.zone !== 'po';
    const COULEURS: Record<EvenementHiver['type'], string> = { froid: BLEU, douceur: ROUGE, pluie: '#0f766e', sec: '#b7791f' };
    const colHiver = g.w * 0.25;
    const hl = Math.min(150, g.h / lignes.length);
    const haut = g.y + (g.h - hl * lignes.length) / 2;
    lignes.forEach((l, i) => {
      const a = Number.isFinite(t) ? avance(t, 0.3 + i * 0.5, 0.7) : 1;
      if (a <= 0) return;
      const y = haut + i * hl;
      ctx.save();
      ctx.globalAlpha = Math.min(1, a * 1.5);
      ctx.beginPath();
      ctx.roundRect(g.x, y + 3, g.w, hl - 6, 10);
      ctx.fillStyle = l.enCours ? (sombre ? 'rgba(210,60,42,0.22)' : 'rgba(210,60,42,0.08)') : sombre ? 'rgba(255,255,255,0.05)' : 'rgba(15,23,42,0.035)';
      ctx.fill();
      const ym = y + hl / 2;
      ecrire(nomHiver(l), g.x + 12, ym - 2, 19, 900, encre, colHiver - 16);
      ecrire(l.enCours ? `en cours${hivers!.finEnCours != null ? ` (au ${jourHiver(hivers!.finEnCours)})` : ''}` : `El Niño ${ecart(l.pic, 2)}`, g.x + 12, ym + 16, 12, 700, l.enCours ? ROUGE : doux, colHiver - 16);
      const ev = l.evenements;
      if (!ev.length) ecrire('Rien de marquant mesuré', g.x + colHiver, ym + 5, 13, 600, doux, g.w - colHiver - 10);
      const pas = Math.min(44, (hl - 12) / Math.max(1, ev.length));
      const y0 = ym - (pas * ev.length) / 2;
      ev.forEach((e, j) => {
        const b = Number.isFinite(t) ? avance(t, 0.55 + i * 0.5 + j * 0.15, 0.5) : 1;
        if (b <= 0) return;
        ctx.save();
        ctx.globalAlpha = Math.min(1, a * 1.5) * Math.min(1, b * 1.5);
        const ye = y0 + j * pas + pas / 2;
        const xp = g.x + colHiver;
        const lp = 70;
        ctx.beginPath();
        ctx.roundRect(xp, ye - 16, lp, 18, 9);
        ctx.fillStyle = COULEURS[e.type];
        ctx.fill();
        ecrire(NOMS_EVENEMENTS[e.type], xp + lp / 2, ye - 3, 10, 900, '#ffffff', lp - 6, 'center');
        const [l1, l2] = phraseEvenement(e, l.annee, multi);
        const xt = xp + lp + 10;
        const max = g.x + g.w - 10 - xt;
        ecrire(l1, xt, ye - 2, 14.5, 800, encre, max);
        ecrire(l2, xt, ye + 14, 12, 600, doux, max);
        ctx.restore();
      });
      ctx.restore();
    });
  }

  /** Carrés de 8 km groupés par couleur (repère « monde »), calculés une fois. */
  const epoquePrete = (() => {
    if (!epoque) return null;
    const { carte: c, choix, zone, fond } = epoque;
    const echelle = echelleEpoque(choix, c);
    const classes = echelle.couleurs.map(() => new Path2D());
    const demi = 0.0375;
    for (let i = 0; i < c.v.length; i++) {
      const coul = couleurEpoque(echelle, valeurEpoque(c, choix, i));
      if (!coul) continue;
      const [la, lo] = [c.lat[i], c.lon[i]];
      const dl = demi / Math.cos((la * Math.PI) / 180);
      const a = versMonde(la + demi, lo - dl);
      const b = versMonde(la - demi, lo + dl);
      classes[echelle.couleurs.indexOf(coul)].rect(a.x, a.y, b.x - a.x, b.y - a.y);
    }
    const cadre = CADRES_EPOQUE[zone];
    const boite = cadre
      ? (() => {
          const [no, se] = [versMonde(cadre[1], cadre[2]), versMonde(cadre[0], cadre[3])];
          return { minX: no.x, minY: no.y, maxX: se.x, maxY: se.y };
        })()
      : fond.boite;
    return {
      echelle, classes, boite, bilan: bilanEpoque(c, choix, zone),
      france: new Path2D(fond.france.map((x) => x.d).join('')), deps: fond.france.map((x) => new Path2D(x.d)),
      terres: new Path2D(fond.terres.join('')), frontieres: new Path2D(fond.frontieres.join('')), vues: new Map<string, Vue>(),
    };
  })();

  /** Pluie ou neige de l'époque, carré par carré, avec les villes et leur valeur. */
  function epoqueVue(o: Outils, g: Bloc) {
    const { ctx, t, sombre, ecrire } = o;
    const p = epoquePrete;
    if (!p || !epoque) return;
    const LEG = 46;
    const cle = `${g.x},${g.y},${g.w},${g.h}`;
    let v = p.vues.get(cle);
    if (!v) p.vues.set(cle, (v = ajusterVue(p.boite, { gauche: g.x, haut: g.y, droite: g.x + g.w, bas: g.y + g.h - LEG }, 0.03)));
    const vu = v;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(g.x, g.y, g.w, g.h, 12);
    ctx.clip();
    ctx.fillStyle = sombre ? '#14284f' : '#cfe0ec';
    ctx.fillRect(g.x, g.y, g.w, g.h);
    const monde = (dessin: () => void) => {
      ctx.save();
      ctx.translate(vu.tx, vu.ty);
      ctx.scale(vu.echelle, vu.echelle);
      dessin();
      ctx.restore();
    };
    const trait = (chemin: Path2D, couleur: string, l: number) => {
      ctx.strokeStyle = couleur;
      ctx.lineWidth = l / vu.echelle;
      ctx.lineJoin = 'round';
      ctx.stroke(chemin);
    };
    monde(() => {
      ctx.fillStyle = sombre ? '#25365f' : '#e6e3da';
      ctx.fill(p.terres, 'evenodd');
      trait(p.frontieres, sombre ? '#445784' : '#b3afa3', 1);
      ctx.fillStyle = sombre ? '#3a4d7d' : '#fbfcfe';
      ctx.fill(p.france);
      // Les carrés, classe après classe (des plus faibles aux plus forts), coupés au bord de la France.
      ctx.save();
      ctx.clip(p.france);
      p.classes.forEach((chemin, k) => {
        const a = Number.isFinite(t) ? avance(t, 0.3 + k * 0.22, 0.5) : 1;
        if (a <= 0) return;
        ctx.globalAlpha = a;
        ctx.fillStyle = p.echelle.couleurs[k];
        ctx.fill(chemin);
      });
      ctx.restore();
      ctx.globalAlpha = 1;
      for (const dep of p.deps) trait(dep, sombre ? 'rgba(255,255,255,0.25)' : 'rgba(71,85,105,0.35)', 0.7);
      trait(p.france, sombre ? 'rgba(255,255,255,0.6)' : 'rgba(51,65,85,0.7)', 1.2);
    });
    // Villes et leur valeur.
    const unite = p.echelle.unite;
    const ecrireV = (x: number) => (unite === 'j' ? `${Math.round(x)} j` : unite === '%' ? `${Math.round(x)} %` : `${Math.round(x)} mm`);
    // Place de chaque étiquette : à droite du point, sinon à gauche, au-dessus ou au-dessous, sans en recouvrir une autre.
    const posees: { x: number; y: number; w: number; h: number }[] = [];
    p.bilan.villes.forEach((vl, k) => {
      const a = Number.isFinite(t) ? avance(t, 2.4 + k * 0.12, 0.4) : 1;
      const e = versEcran(versMonde(vl.lat, vl.lon), vu);
      if (e.x < g.x + 10 || e.x > g.x + g.w - 10 || e.y < g.y + 10 || e.y > g.y + g.h - LEG - 10) return;
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, a));
      ctx.beginPath();
      ctx.arc(e.x, e.y, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = '#111827';
      ctx.fill();
      const nom = vl.nom;
      const val = vl.v == null ? '' : ecrireV(vl.v);
      ctx.font = `800 13px ${POLICE}`;
      const wn = ctx.measureText(nom).width;
      ctx.font = `900 14px ${POLICE}`;
      const wv = val ? ctx.measureText(val).width : 0;
      const w = Math.max(wn, wv) + 14;
      const h = val ? 38 : 22;
      const essais = [[e.x + 7, e.y - h / 2], [e.x - 7 - w, e.y - h / 2], [e.x - w / 2, e.y - h - 7], [e.x - w / 2, e.y + 7]];
      const dans = ([x, y]: number[]) => x >= g.x + 4 && x + w <= g.x + g.w - 4 && y >= g.y + 4 && y + h <= g.y + g.h - LEG - 2;
      const libre = ([x, y]: number[]) => posees.every((r) => x + w + 3 < r.x || r.x + r.w + 3 < x || y + h + 3 < r.y || r.y + r.h + 3 < y);
      const place = essais.find((q) => dans(q) && libre(q));
      if (!place) {
        ctx.restore();
        return;
      }
      const [x, y] = place;
      posees.push({ x, y, w, h });
      if (a <= 0) {
        ctx.restore();
        return;
      }
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 7);
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.shadowColor = 'rgba(15,23,42,0.18)';
      ctx.shadowBlur = 6;
      ctx.fill();
      ctx.shadowColor = 'transparent';
      ecrire(nom, x + 7, y + 15, 13, 800, '#1f2937');
      if (val) ecrire(val, x + 7, y + 32, 14, 900, unite === 'j' ? '#1e40af' : unite === '%' ? (vl.v! >= 100 ? '#2166ac' : '#b35806') : '#08519c');
      ctx.restore();
    });
    // Légende : une case par classe, le seuil dessous.
    const ly = g.y + g.h - LEG + 6;
    ctx.fillStyle = sombre ? 'rgba(15,23,42,0.75)' : 'rgba(255,255,255,0.92)';
    ctx.beginPath();
    ctx.roundRect(g.x + 8, ly, g.w - 16, LEG - 14, 8);
    ctx.fill();
    const titreLeg = unite === 'j' ? 'Jours de neige au sol' : unite === '%' ? '% de la pluie normale' : 'Pluie (mm)';
    ecrire(titreLeg, g.x + 18, ly + 21, 13, 800, sombre ? '#ffffff' : '#1f2937', g.w * 0.3);
    const x0 = g.x + 18 + g.w * 0.31;
    const lw = (g.x + g.w - 18 - x0) / p.echelle.couleurs.length;
    p.echelle.couleurs.forEach((coul, k) => {
      ctx.fillStyle = coul;
      ctx.fillRect(x0 + k * lw, ly + 5, lw - 2, 11);
      const s = p.echelle.seuils[k];
      ecrire(k === 0 && unite === '%' ? '< 25' : `${s}${k === p.echelle.couleurs.length - 1 ? '+' : ''}`, x0 + k * lw + (lw - 2) / 2, ly + 29, 11, 700, sombre ? '#dbe4f3' : '#475569', lw - 2, 'center');
    });
    ctx.restore();
  }

  return (ctx: Ctx, mise: Mise, hab: Habillage, textes: TextesFiche, ratio: number, instant = Infinity) => {
    // Toute la place sous les cases (comme les autres cartes du Studio), pas seulement celle du graphique.
    const bloc = CARTES_CIEL[mise.id === 'print' ? '4x5' : mise.id];
    dessinerCadre(
      ctx,
      {
        cases: vue === 'cartes' && epoque && epoquePrete ? casesEpoque(epoque.choix, epoque.ligne, epoquePrete.bilan, epoque.zone) : casesElNino(d),
        pastille: 'EL NIÑO',
        temperature: [210, 60, 42],
        sansJours: true,
        deuxLignes: true,
        graphe: (o) => (vue === 'carte' ? carte(o, bloc) : vue === 'prevision' ? prevision(o, bloc) : vue === 'hivers' ? hiversVue(o, bloc) : vue === 'episodes' ? episodesVue(o, bloc) : vue === 'cartes' ? epoqueVue(o, bloc) : histoire(o, bloc)),
      },
      mise,
      hab,
      textes,
      ratio,
      instant
    );
  };
}
