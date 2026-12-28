import { avance, type TextesFiche } from './affiche-fiche';
import type { Habillage, Mise } from './affiche-style';
import { degres, detail66, ecrire66, type Fiche66, type Mesure66, type Rang66 } from './le66';

/** Visuels « Le 66 en chiffres », aux couleurs sang et or : la commune en vedette sur sa photo (ou un paysage dessiné), puis le classement. */
const ROUGE = '#C8102E', OR = '#FFD700', BORDEAUX = '#850F24', BLEU = '#087EBC', CREME = '#FFF8E8';
const TON: Record<string, string> = { chaud: '#D9480F', froid: BLEU, vent: '#5B3A8E', pluie: '#1F66B8' };
const TON_MESURE: Record<Mesure66, string> = { tx: TON.chaud, tn: TON.froid, raf: ROUGE, rr: TON.pluie, chauffe: TON.chaud, refroidit: TON.froid, amplitude: BORDEAUX };
const TITRE = `'Montserrat Meteo', sans-serif`, TEXTE = `'Inter Meteo', sans-serif`;
export interface Photo66 { image: CanvasImageSource & { width: number; height: number }; credit: string }
export interface Decor66 { photo: Photo66 | null; partenaire: string }
interface Boite { x: number; y: number; w: number; h: number }
/** Place du bandeau, de la commune en vedette, du classement et du pied. */
interface Plan66 { tete: Boite & { titre: number }; heros: Boite; liste: Boite; pied: Boite; bande: number }
const PLANS: Record<'4x5' | '16x9' | '9x16', Plan66> = {
  '4x5': { bande: 20, tete: { x: 40, y: 20, w: 720, h: 170, titre: 44 }, heros: { x: 0, y: 190, w: 800, h: 330 }, liste: { x: 40, y: 540, w: 720, h: 330 }, pied: { x: 40, y: 884, w: 720, h: 96 } },
  '16x9': { bande: 16, tete: { x: 40, y: 16, w: 1200, h: 128, titre: 38 }, heros: { x: 0, y: 144, w: 620, h: 476 }, liste: { x: 648, y: 164, w: 592, h: 440 }, pied: { x: 40, y: 628, w: 1200, h: 76 } },
  '9x16': { bande: 76, tete: { x: 40, y: 76, w: 640, h: 210, titre: 44 }, heros: { x: 0, y: 286, w: 720, h: 390 }, liste: { x: 40, y: 698, w: 640, h: 370 }, pied: { x: 40, y: 1080, w: 640, h: 96 } },
};

export function dessinateur66(f: Fiche66, decor: Decor66) {
  return (ctx: CanvasRenderingContext2D, mise: Mise, _hab: Habillage, textes: TextesFiche, ratio: number, t = Infinity): void => {
    const plan = PLANS[mise.id === 'print' ? '4x5' : mise.id];
    const { L, H } = mise;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.globalAlpha = 1;
    ctx.textBaseline = 'alphabetic';
    const police = (g: number, s: number, p = TEXTE) => { ctx.font = `${g} ${s}px ${p}`; };
    const ecrire = (s: string, x: number, y: number, taille: number, couleur: string, o: { g?: number; max?: number; a?: CanvasTextAlign; p?: string } = {}) => {
      const { g = 700, max = Infinity, a = 'left', p = TEXTE } = o;
      ctx.textAlign = a;
      police(g, taille, p);
      const w = ctx.measureText(s).width;
      const vu = w > max ? (taille * max) / w : taille;
      police(g, vu, p);
      ctx.fillStyle = couleur;
      ctx.fillText(s, x, y);
      return Math.min(w, max);
    };
    const lignes = (s: string, max: number) => s.split('\n').flatMap((par) => {
      const l: string[] = [];
      for (const mot of par.split(/ +/)) {
        const essai = l.length ? `${l[l.length - 1]} ${mot}` : mot;
        // La ponctuation double reste avec le mot qui la précède.
        if (l.length && (ctx.measureText(essai).width <= max || /^[:!?–]$/.test(mot))) l[l.length - 1] = essai; else l.push(mot);
      }
      return l;
    });
    const pave = (b: Boite, couleur: string | CanvasGradient, r = 14) => { ctx.beginPath(); ctx.roundRect(b.x, b.y, b.w, b.h, r); ctx.fillStyle = couleur; ctx.fill(); };
    /** Apparition : montée et fondu. */
    const entrer = (debut: number, dessin: () => void) => {
      const a = avance(t, debut, 0.6);
      if (a <= 0) return;
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(0, (1 - a) * 18);
      dessin();
      ctx.restore();
    };
    /** Bandes sang et or. */
    const senyera = (x: number, y: number, w: number, h: number) => { for (let i = 0; i < 9; i++) { ctx.fillStyle = i % 2 ? ROUGE : OR; ctx.fillRect(x, y + (h * i) / 9, w, h / 9 + 0.4); } };
    /** Le Canigou, vu de la plaine. */
    const canigo = (x: number, base: number, w: number, h: number, couleur: string, neige?: string) => {
      const P = [0, 0.04, 0.1, 0.12, 0.17, 0.2, 0.26, 0.33, 0.32, 0.46, 0.37, 0.52, 0.42, 0.7, 0.455, 0.76, 0.48, 0.92, 0.5, 1, 0.525, 0.9, 0.56, 0.93, 0.6, 0.74, 0.66, 0.62, 0.72, 0.5, 0.8, 0.33, 0.88, 0.2, 1, 0.07];
      const trace = () => { ctx.beginPath(); ctx.moveTo(x, base); for (let i = 0; i < P.length; i += 2) ctx.lineTo(x + P[i] * w, base - P[i + 1] * h); ctx.lineTo(x + w, base); ctx.closePath(); };
      trace(); ctx.fillStyle = couleur; ctx.fill();
      if (neige) { ctx.save(); trace(); ctx.clip(); ctx.beginPath(); ctx.moveTo(x + w * 0.38, base - h * 1.1); for (let i = 0; i <= 12; i++) ctx.lineTo(x + w * (0.38 + i * 0.022), base - h * (i % 2 ? 0.63 : 0.76)); ctx.lineTo(x + w * 0.66, base - h * 1.1); ctx.fillStyle = neige; ctx.fill(); ctx.restore(); }
    };

    // Fond crème, reliefs en filigrane.
    ctx.fillStyle = CREME;
    ctx.fillRect(0, 0, L, H);
    canigo(-L * 0.1, H, L * 1.2, H * 0.13, '#FBE7B0');

    // Bandeau : sang et or, titre blanc et or.
    const T = plan.tete;
    ctx.fillStyle = ROUGE;
    ctx.fillRect(0, 0, L, T.y + T.h);
    senyera(0, 0, L, plan.bande);
    police(900, T.titre, TITRE);
    let taille = T.titre;
    let l = lignes(textes.titre.toLocaleUpperCase('fr-FR').replace(/°c/gi, '°C').replace(/KM\/H/g, 'km/h').replace(/(\d) MM\b/g, '$1 mm'), T.w);
    while (l.length > 2 && taille > 24) { taille -= 2; police(900, taille, TITRE); l = lignes(textes.titre.toLocaleUpperCase('fr-FR').replace(/°c/gi, '°C').replace(/KM\/H/g, 'km/h').replace(/(\d) MM\b/g, '$1 mm'), T.w); }
    const haut = T.y + (T.h - (l.length * taille * 1.1 + 34)) / 2 + taille * 0.82;
    l.forEach((s, i) => ecrire(s, T.x, haut + i * taille * 1.1, taille, i === l.length - 1 && l.length > 1 ? OR : '#fff', { g: 900, p: TITRE, max: T.w }));
    ecrire(textes.sous, T.x, haut + (l.length - 1) * taille * 1.1 + 36, 20, '#fff', { g: 600, max: T.w });

    // Commune en vedette : photo, sinon paysage dessiné.
    const B = plan.heros;
    ctx.save();
    ctx.beginPath(); ctx.rect(B.x, B.y, B.w, B.h); ctx.clip();
    if (decor.photo) {
      const { width: w, height: h } = decor.photo.image;
      const lent = 1.02 + 0.05 * (Number.isFinite(t) ? Math.min(1, t / 9) : 0);
      const k = Math.max(B.w / w, B.h / h) * lent;
      ctx.drawImage(decor.photo.image, B.x + (B.w - w * k) / 2, B.y + (B.h - h * k) * 0.28, w * k, h * k);
    } else {
      const g = ctx.createLinearGradient(0, B.y, 0, B.y + B.h);
      const nuit = f.sujet === 'reveil' || f.mesure === 'tn' || f.mesure === 'refroidit';
      const arrets = f.mesure === 'rr' ? ['#5b7fa3', '#a9c1d6', '#dfe7ee'] : nuit ? ['#2f6fae', '#f3a66b', '#ffd98a'] : ['#1d8fd1', '#8fd0f0', '#ffe9a8'];
      arrets.forEach((c, i) => g.addColorStop(i / 2, c));
      ctx.fillStyle = g; ctx.fillRect(B.x, B.y, B.w, B.h);
      const sx = B.x + B.w * 0.8, sy = B.y + B.h * (nuit ? 0.62 : 0.26);
      if (f.mesure !== 'rr') { ctx.fillStyle = 'rgba(255,226,120,.35)'; ctx.beginPath(); ctx.arc(sx, sy, B.h * 0.2, 0, 7); ctx.fill(); ctx.fillStyle = OR; ctx.beginPath(); ctx.arc(sx, sy, B.h * 0.12, 0, 7); ctx.fill(); }
      canigo(B.x - B.w * 0.05, B.y + B.h, B.w * 1.15, B.h * 0.62, '#6f8fb5', '#ffffff');
      canigo(B.x + B.w * 0.3, B.y + B.h, B.w * 1.1, B.h * 0.3, '#4c7a52');
      canigo(B.x - B.w * 0.5, B.y + B.h, B.w * 1.2, B.h * 0.24, '#5f8f4e');
    }
    if (f.sujet === 'vent' || (f.mesure === 'raf' && !f.duel)) {
      // Filets de vent, qui défilent.
      ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineCap = 'round';
      const tt = Number.isFinite(t) ? t : 2;
      for (let i = 0; i < 9; i++) { const y = B.y + B.h * (0.08 + i * 0.075), long = B.w * (0.16 + 0.12 * ((i * 7) % 5) / 5), x = ((i * 263 + tt * (170 + i * 23)) % (B.w + long * 2)) + B.x - long * 2; ctx.lineWidth = 2 + (i % 3); ctx.beginPath(); ctx.moveTo(x, y); ctx.bezierCurveTo(x + long * 0.35, y - 9, x + long * 0.65, y + 9, x + long, y); ctx.stroke(); }
    }
    ctx.restore();
    const voile = (x: number, y: number, w: number, h: number) => { if (!decor.photo) { y += h * 0.45; h *= 0.55; } const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, 'rgba(60,5,15,0)'); g.addColorStop(0.55, 'rgba(60,5,15,.62)'); g.addColorStop(1, 'rgba(60,5,15,.86)'); ctx.fillStyle = g; ctx.fillRect(x, y, w, h); };
    const marge = B.x + 40;
    const largeur = B.w - 80;

    if (f.quiz) {
      // Quatre cartes, une par question : l'une sous l'autre, ou deux par deux au format large.
      const { questions, revele } = f.quiz;
      const large = plan === PLANS['16x9'];
      const Q = { x: 40, y: B.y + 16, w: L - 80, h: plan.liste.y + plan.liste.h - B.y - 16 };
      ctx.fillStyle = CREME; ctx.fillRect(0, B.y, L, Math.max(B.h, Q.h + 16)); canigo(-L * 0.1, H, L * 1.2, H * 0.13, '#FBE7B0');
      const col = large ? 2 : 1, g = 12, w = (Q.w - g * (col - 1)) / col, h = (Q.h - g * (Math.ceil(questions.length / col) - 1)) / Math.ceil(questions.length / col);
      const VERT = '#1E8449';
      questions.forEach((x, i) => entrer(0.3 + i * 0.7, () => {
        const b = { x: Q.x + (i % col) * (w + g), y: Q.y + Math.floor(i / col) * (h + g), w, h };
        pave(b, '#fff', 16);
        const r = 21, ty = b.y + h * (revele ? 0.22 : 0.27);
        ctx.fillStyle = ROUGE; ctx.beginPath(); ctx.arc(b.x + 18 + r, ty, r, 0, 7); ctx.fill();
        ecrire(String(i + 1), b.x + 18 + r, ty + 9, 26, OR, { a: 'center', g: 900, p: TITRE });
        ecrire(x.q, b.x + 74, ty + 9, 27, BORDEAUX, { g: 800, max: w - 94 });
        const pl = (w - 36 - 20) / 3, ph = Math.min(64, h * 0.36), py = b.y + h * (revele ? 0.4 : 0.52);
        x.choix.forEach((c, k) => {
          const bon = revele && k === x.bonne;
          const px = b.x + 18 + k * (pl + 10);
          ctx.save();
          if (revele && !bon) ctx.globalAlpha *= 0.45;
          pave({ x: px, y: py, w: pl, h: ph }, bon ? VERT : '#FFF1C2', 12);
          ctx.fillStyle = bon ? '#fff' : ROUGE; ctx.beginPath(); ctx.arc(px + 26, py + ph / 2, 16, 0, 7); ctx.fill();
          ecrire(bon ? '✓' : 'ABC'[k], px + 26, py + ph / 2 + 7, 20, bon ? VERT : '#fff', { a: 'center', g: 900 });
          // Un nom trop long (Saint-Paul-de-Fenouillet) passe sur deux lignes, coupé à un tiret ou à un espace.
          police(800, 23);
          const encre = bon ? '#fff' : '#2b1a12', place = pl - 58;
          const coupes = ctx.measureText(c).width > place * 1.15 ? [...c.matchAll(/[- ]/g)].map((m) => m.index + 1) : [];
          if (coupes.length) {
            const k2 = coupes.reduce((p, q) => (Math.abs(q - c.length / 2) < Math.abs(p - c.length / 2) ? q : p));
            ecrire(c.slice(0, k2).trim(), px + 50, py + ph / 2 - 3, 18, encre, { g: 800, max: place });
            ecrire(c.slice(k2), px + 50, py + ph / 2 + 17, 18, encre, { g: 800, max: place });
          } else ecrire(c, px + 50, py + ph / 2 + 8, 23, encre, { g: 800, max: place });
          ctx.restore();
        });
        if (revele && x.detail) ecrire(x.detail, b.x + 20, b.y + h * 0.92, 19, '#5e4a3c', { g: 700, max: w - 40 });
      }));
    } else if (f.duel) {
      const { a, b, gagnant, mot, lignes: tableau, bande, reponse } = f.duel;
      const m = B.w / 2;
      ctx.fillStyle = 'rgba(200,16,46,.9)'; ctx.fillRect(B.x, B.y, m, B.h);
      // Avec un score, chaque commune a la couleur de ses jours gagnés dans la bande : sang et or.
      ctx.fillStyle = bande ? OR : 'rgba(133,15,36,.94)'; ctx.fillRect(B.x + m, B.y, m, B.h);
      const cote = (cx: number, c: typeof a, g: boolean, d: number) => entrer(d, () => {
        if (g) { pave({ x: cx - 82, y: B.y + 18, w: 164, h: 34 }, OR, 17); ecrire('VAINQUEUR', cx, B.y + 42, 19, BORDEAUX, { a: 'center', g: 900 }); }
        ecrire(c.nom, cx, B.y + B.h * 0.38, 46, '#fff', { a: 'center', g: 900, p: TITRE, max: m - 60 });
        ecrire(c.valeur, cx, B.y + B.h * 0.7, c.valeur === 'pas mesuré' ? 40 : 80, g || c.valeur === '?' ? OR : '#fff', { a: 'center', g: 900, p: TITRE, max: m - 70 });
        ecrire(c.info, cx, B.y + B.h * 0.86, 20, '#fff', { a: 'center', g: 600 });
      });
      const coteScore = (cx: number, c: typeof a, encre: string, d: number) => entrer(d, () => {
        const larg = m - 84;
        ecrire(c.nom, cx, B.y + B.h * 0.24, 44, encre, { a: 'center', g: 900, p: TITRE, max: larg });
        ecrire(c.valeur, cx, B.y + B.h * 0.6, Math.min(110, B.h * 0.32), encre, { a: 'center', g: 900, p: TITRE });
        ecrire(c.info, cx, B.y + B.h * 0.73, 25, encre, { a: 'center', g: 800 });
        ecrire(c.bas ?? '', cx, B.y + B.h * 0.89, 19, encre, { a: 'center', g: 600, max: m - 40 });
      });
      if (bande) { coteScore(B.x + m / 2, a, '#fff', 0.3); coteScore(B.x + m * 1.5, b, BORDEAUX, 0.8); } else {
      cote(B.x + m / 2, a, gagnant === 'a', 0.3);
      cote(B.x + m * 1.5, b, gagnant === 'b', 0.8);
      }
      entrer(1.2, () => { const y = B.y + B.h * 0.5; ctx.fillStyle = bande ? '#fff' : OR; ctx.beginPath(); ctx.arc(B.x + m, y, 36, 0, 7); ctx.fill(); ecrire('VS', B.x + m, y + 12, 32, ROUGE, { a: 'center', g: 900, p: TITRE }); });
      const Z = plan.liste;
      if (bande) {
        const n = bande.jours.length;
        const pas = Z.w / n, l = pas - Math.max(3, pas * 0.16);
        const yb = Z.y + Z.h * 0.17, hb = Math.min(46, Z.h * 0.12);
        ecrire(bande.legende, Z.x + Z.w / 2, Z.y + Z.h * 0.08, 20, '#3d2a1d', { a: 'center', g: 700, max: Z.w });
        bande.jours.forEach((q, i) => entrer(1.4 + i * 0.05, () => {
          const c = { x: Z.x + i * pas, y: yb + (q === 'a' ? -7 : q === 'b' ? 7 : 0), w: l, h: hb };
          if (!q) { ctx.fillStyle = '#d8c9ad'; ctx.fillRect(c.x + l / 2 - 1.5, yb + hb * 0.3, 3, hb * 0.4); return; }
          pave(c, q === 'a' ? ROUGE : q === 'b' ? OR : '#fff', 5);
          ctx.lineWidth = 1.5; ctx.strokeStyle = q === 'a' ? ROUGE : '#B08A00'; ctx.stroke();
        }));
        entrer(3, () => {
          ecrire(mot, Z.x + Z.w / 2, Z.y + Z.h * 0.55, 54, ROUGE, { a: 'center', g: 900, p: TITRE, max: Z.w });
          ecrire('Votre pronostic, et à combien ?', Z.x + Z.w / 2, Z.y + Z.h * 0.75, 36, BORDEAUX, { a: 'center', g: 800, max: Z.w });
          ecrire(reponse ?? '', Z.x + Z.w / 2, Z.y + Z.h * 0.9, 25, '#3d2a1d', { a: 'center', g: 600, max: Z.w });
        });
      } else if (!tableau.length) entrer(1.6, () => {
        ecrire(mot, Z.x + Z.w / 2, Z.y + Z.h * 0.32, 58, ROUGE, { a: 'center', g: 900, p: TITRE, max: Z.w });
        ecrire('Votez en commentaire !', Z.x + Z.w / 2, Z.y + Z.h * 0.56, 36, BORDEAUX, { a: 'center', g: 800, max: Z.w });
        ecrire(reponse ?? 'Réponse ce soir', Z.x + Z.w / 2, Z.y + Z.h * 0.74, 26, '#3d2a1d', { a: 'center', g: 600, max: Z.w });
      });
      else tableau.forEach((x, i) => entrer(1.4 + i * 0.25, () => {
        const h = Math.min(84, Z.h / tableau.length);
        const y = Z.y + i * h, cy = y + (h - 8) / 2 + 9;
        const gros = x.nom.toLocaleUpperCase('fr-FR') === mot;
        pave({ x: Z.x, y, w: Z.w, h: h - 8 }, gros ? '#FFEFB0' : '#fff', 12);
        ecrire(x.nom, Z.x + Z.w / 2, cy - 2, 21, BORDEAUX, { a: 'center', g: 800, max: Z.w * 0.36 });
        const v = (s: string, g: boolean, px: number, al: CanvasTextAlign) => ecrire(s, px, cy, s === 'pas mesuré' ? 19 : 29, g ? ROUGE : '#5e4a3c', { a: al, g: g ? 900 : 700, p: g ? TITRE : TEXTE, max: Z.w * 0.3 });
        v(x.a, x.gagnant === 'a', Z.x + 20, 'left');
        v(x.b, x.gagnant === 'b', Z.x + Z.w - 20, 'right');
      }));
    } else if (f.ecart) {
      const e = f.ecart;
      const m = B.w / 2;
      ctx.fillStyle = 'rgba(200,16,46,.66)'; ctx.fillRect(B.x, B.y, m, B.h);
      ctx.fillStyle = 'rgba(8,110,170,.78)'; ctx.fillRect(B.x + m, B.y, m, B.h);
      const cote = (cx: number, nom: string, v: number, mot: string, d: number) => entrer(d, () => { ecrire(mot, cx, B.y + B.h * 0.24, 22, '#fff', { a: 'center', g: 700 }); ecrire(nom, cx, B.y + B.h * 0.43, 48, '#fff', { a: 'center', g: 900, p: TITRE, max: m - 36 }); ecrire(degres(v), cx, B.y + B.h * 0.72, 78, OR, { a: 'center', g: 900, p: TITRE, max: m - 36 }); });
      cote(B.x + m / 2, e.chaud, e.tChaud, 'LE PLUS CHAUD', 0.3);
      cote(B.x + m * 1.5, e.froid, e.tFroid, 'LE PLUS FROID', 0.8);
      const Z = plan.liste;
      entrer(1.4, () => {
        const k = Number.isFinite(t) ? avance(t, 1.4, 1.6) : 1;
        ecrire(degres(k < 1 ? Math.round(e.v * k * 10) / 10 : e.v), Z.x + Z.w / 2, Z.y + Z.h * 0.5, Math.min(140, Z.h * 0.42), ROUGE, { a: 'center', g: 900, p: TITRE, max: Z.w });
        ecrire('D’ÉCART DANS LE MÊME DÉPARTEMENT', Z.x + Z.w / 2, Z.y + Z.h * 0.68, 28, BORDEAUX, { a: 'center', g: 800, max: Z.w });
        ecrire(e.quand, Z.x + Z.w / 2, Z.y + Z.h * 0.82, 22, '#3d2a1d', { a: 'center', g: 600, max: Z.w });
      });
    } else if (f.heros) {
      voile(B.x, B.y + B.h * 0.3, B.w, B.h * 0.7);
      const h = f.heros;
      entrer(0.3, () => {
        ecrire(h.nom, marge, B.y + B.h - 112, 58, '#fff', { g: 900, p: TITRE, max: largeur });
        ecrire(h.valeur, marge, B.y + B.h - 32, 84, OR, { g: 900, p: TITRE, max: largeur * 0.56 });
        h.droite.forEach((s, i) => ecrire(s, B.x + B.w - 40, B.y + B.h - 34 - (h.droite.length - 1 - i) * 27, 20, '#fff', { a: 'right', g: 700, max: largeur * 0.42 }));
      });
    } else if (f.vedette) {
      voile(B.x, B.y + B.h * 0.3, B.w, B.h * 0.7);
      const v = f.vedette;
      const m: Mesure66 = f.mesure ?? (f.sujet === 'reveil' ? 'tn' : f.cases?.[2]?.lieu.startsWith(v.nom) && textes.titre.includes('km/h') ? 'raf' : 'tx');
      const val = f.liste[0]?.v ?? (m === 'tn' ? v.tn! : m === 'raf' ? v.raf! : v.tx!);
      entrer(0.3, () => {
        ecrire(v.nom, marge, B.y + B.h - 112, 58, '#fff', { g: 900, p: TITRE, max: largeur });
        ecrire(ecrire66(m, val), marge, B.y + B.h - 32, 84, OR, { g: 900, p: TITRE, max: largeur * 0.64 });
        ecrire(detail66(v, m), B.x + B.w - 40, B.y + B.h - 60, 19, '#fff', { a: 'right', g: 600, max: largeur * 0.34 });
        if (v.secteur) ecrire(v.secteur, B.x + B.w - 40, B.y + B.h - 34, 19, '#fff', { a: 'right', g: 600, max: largeur * 0.34 });
      });
    } else {
      voile(B.x, B.y + B.h * 0.3, B.w, B.h * 0.7);
      entrer(0.3, () => { ecrire('Tout le 66 à sec', marge, B.y + B.h - 104, 58, '#fff', { g: 900, p: TITRE, max: largeur }); ecrire('0 mm', marge, B.y + B.h - 30, 78, OR, { g: 900, p: TITRE }); });
    }
    if (decor.photo?.credit) { ctx.shadowColor = 'rgba(0,0,0,.8)'; ctx.shadowBlur = 4; ecrire(decor.photo.credit, B.x + B.w - 12, B.y + 18, 11.5, '#fff', { a: 'right', g: 500, max: B.w - 24 }); ctx.shadowBlur = 0; }

    // Classement.
    const Z = plan.liste;
    const rangs = (liste: Rang66[], b: Boite, mesure: Mesure66 | null, d0: number, entete = '', nb = liste.length) => {
      const e = entete ? 34 : 0;
      if (entete) ecrire(entete, b.x, b.y + 22, 21, BORDEAUX, { g: 800, max: b.w });
      const h = Math.min(80, (b.h - e) / nb);
      const maxi = Math.max(...liste.map((x) => Math.abs(x.v)), 0.1);
      liste.forEach((x, i) => entrer(d0 + i * 0.22, () => {
        const y = b.y + e + i * h;
        const c = mesure ? TON_MESURE[mesure] : TON.chaud;
        pave({ x: b.x, y, w: b.w, h: h - 7 }, '#fff', 12);
        if (mesure !== 'tn' && mesure) { const a = avance(t, d0 + i * 0.22, 0.9); ctx.globalAlpha *= 0.16; pave({ x: b.x, y, w: Math.max(24, b.w * (Math.abs(x.v) / maxi) * a), h: h - 7 }, c, 12); ctx.globalAlpha /= 0.16; }
        const cy = y + (h - 7) / 2;
        const s = Math.min(27, h * 0.46);
        let gx = b.x + 14;
        if (x.rang) { ctx.fillStyle = x.rang === 1 ? OR : ROUGE; ctx.beginPath(); ctx.arc(b.x + 8 + s * 0.8, cy, s * 0.72, 0, 7); ctx.fill(); ecrire(String(x.rang), b.x + 8 + s * 0.8, cy + s * 0.29, s * 0.82, x.rang === 1 ? BORDEAUX : '#fff', { a: 'center', g: 900 }); gx = b.x + 18 + s * 1.6; }
        const val = mesure ? ecrire66(mesure, x.v) : degres(x.v);
        const w = ecrire(val, b.x + b.w - 14, cy + s * 0.36, s * 1.12, c, { a: 'right', g: 900, p: TITRE });
        const n = ecrire(x.groupe ?? x.s.nom, gx, cy + s * 0.34, s, '#2b1a12', { g: 800, max: b.x + b.w - gx - w - 30 });
        const info = x.groupe ? x.s.nom : x.s.alt != null ? `${x.s.alt.toLocaleString('fr-FR')} m` : '';
        if (info && gx + n + (x.groupe ? 20 + info.length * s * 0.38 : 90) < b.x + b.w - w - 24) ecrire(info, gx + n + 10, cy + s * 0.32, s * 0.68, '#7a6658', { g: 600 });
      }));
    };
    if (f.duel || f.quiz) { /* déjà dessiné */ }
    else if (f.courbe && f.compteurs) {
      // Rafales heure par heure, puis heures passées au-dessus de chaque seuil.
      const P = f.courbe.points, hb = Math.min(82, Z.h * 0.25), G = { x: Z.x + 46, y: Z.y + 10, w: Z.w - 46, h: Z.h - hb - 66 };
      const haut = Math.max(60, Math.ceil(Math.max(...P.map((p) => p.v ?? 0)) / 20) * 20);
      const X = (i: number) => G.x + (G.w * i) / Math.max(1, P.length - 1), Y = (v: number) => G.y + G.h * (1 - v / haut);
      pave({ x: Z.x, y: Z.y - 6, w: Z.w, h: Z.h - hb - 14 }, '#fff', 12);
      for (let v = 0; v <= haut; v += haut > 100 ? 40 : 20) { ctx.strokeStyle = v === 0 ? '#b9a898' : '#eadfce'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(G.x, Y(v)); ctx.lineTo(G.x + G.w - 10, Y(v)); ctx.stroke(); ecrire(String(v), G.x - 8, Y(v) + 5, 14, '#7a6658', { a: 'right', g: 700 }); }
      const pas = P.length > 60 ? 24 : 6;
      let vu = '';
      P.forEach((p, i) => {
        const d = new Date(p.t);
        const heure = Number(d.toLocaleTimeString('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit' }).slice(0, 2));
        if (pas === 24 ? heure !== 12 : heure % 6 || i > P.length - 2) return;
        const s = pas === 24 ? d.toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris', weekday: 'short', day: 'numeric' }) : `${heure} h`;
        if (s !== vu) ecrire(s, X(i), G.y + G.h + 22, 14, '#5e4a3c', { a: 'center', g: 700 });
        vu = s;
      });
      ctx.save();
      ctx.beginPath(); ctx.rect(G.x, G.y - 6, G.w * avance(t, 0.8, 2.2), G.h + 8); ctx.clip();
      const l = Math.max(1.5, G.w / P.length - (P.length > 60 ? 0.6 : 3));
      P.forEach((p, i) => { if (p.v == null) return; ctx.fillStyle = p.v >= 100 ? '#7B1535' : p.v >= 90 ? ROUGE : p.v >= 70 ? '#E8731A' : p.v >= 50 ? '#EFB400' : '#9DB9CC'; ctx.fillRect(X(i) - l / 2, Y(p.v), l, G.h * (p.v / haut)); });
      ctx.restore();
      const n = f.compteurs.length, w = (Z.w - 8 * (n - 1)) / n, y = Z.y + Z.h - hb;
      ecrire('Nombre d’heures où les rafales ont atteint :', Z.x, y - 8 + 2, 16, BORDEAUX, { g: 800, max: Z.w });
      f.compteurs.forEach((c, i) => entrer(1.6 + i * 0.15, () => { const nul = c.valeur === '0 h'; pave({ x: Z.x + i * (w + 8), y: y + 4, w, h: hb - 4 }, nul ? '#f3ead6' : ROUGE, 10); ecrire(c.nom, Z.x + i * (w + 8) + w / 2, y + hb * 0.38, 16, nul ? '#7a6658' : '#fff', { a: 'center', g: 700, max: w - 8 }); ecrire(c.valeur, Z.x + i * (w + 8) + w / 2, y + hb * 0.82, 28, nul ? '#7a6658' : OR, { a: 'center', g: 900, p: TITRE, max: w - 8 }); }));
    } else if (f.seule) entrer(1, () => f.seule!.forEach((s, i) => ecrire(s, Z.x + Z.w / 2, Z.y + Z.h * 0.42 + i * 46, 30, i ? '#3d2a1d' : BORDEAUX, { a: 'center', g: 800, max: Z.w })));
    else if (f.lignes?.length) {
      const h = Math.min(80, Z.h / f.lignes.length), s = Math.min(27, h * 0.46);
      f.lignes.forEach((x, i) => entrer(1 + i * 0.22, () => {
        const y = Z.y + i * h, cy = y + (h - 7) / 2, c = TON_MESURE[x.ton];
        pave({ x: Z.x, y, w: Z.w, h: h - 7 }, '#fff', 12);
        if (x.part != null) { ctx.globalAlpha *= 0.16; pave({ x: Z.x, y, w: Math.max(24, Z.w * x.part * avance(t, 1 + i * 0.22, 0.9)), h: h - 7 }, c, 12); ctx.globalAlpha /= 0.16; }
        let gx = Z.x + 16;
        if (x.rang) { ctx.fillStyle = x.rang === 1 ? OR : ROUGE; ctx.beginPath(); ctx.arc(Z.x + 8 + s * 0.8, cy, s * 0.72, 0, 7); ctx.fill(); ecrire(String(x.rang), Z.x + 8 + s * 0.8, cy + s * 0.29, s * 0.82, x.rang === 1 ? BORDEAUX : '#fff', { a: 'center', g: 900 }); gx = Z.x + 18 + s * 1.6; }
        const w = ecrire(x.valeur, Z.x + Z.w - 14, cy + s * 0.36, s * 1.12, c, { a: 'right', g: 900, p: TITRE });
        const place = Z.x + Z.w - gx - w - 30;
        const e = x.marque ? Math.min(118, place * 0.3) : 0;
        if (x.marque) { const sur = x.marque === 'Confirmé', v = x.marque === 'À vérifier'; pave({ x: Z.x + Z.w - w - 28 - e, y: cy - 13, w: e, h: 26 }, sur ? '#1E8449' : v ? OR : '#e8dccb', 13); ecrire(x.marque, Z.x + Z.w - w - 28 - e / 2, cy + 5, 14, sur ? '#fff' : BORDEAUX, { a: 'center', g: 800, max: e - 12 }); }
        // Deux lignes quand la place en hauteur le permet, sinon le détail suit le nom.
        if (h >= 52 && x.info) { ecrire(x.nom, gx, cy - 1, s * 0.9, '#2b1a12', { g: 800, max: place - e - 8 }); ecrire(x.info, gx, cy + s * 0.78, Math.min(16, s * 0.62), '#6b5748', { g: 600, max: place - e - 8 }); }
        else { const n = ecrire(x.nom, gx, cy + s * 0.34, s, '#2b1a12', { g: 800, max: place - e }); if (x.info && place - e - n > 60) ecrire(x.info, gx + n + 10, cy + s * 0.32, s * 0.66, '#6b5748', { g: 600, max: place - e - n - 16 }); }
      }));
    } else if (f.cases) {
      const n = f.cases.length, col = 2, rang = Math.ceil(n / col), g = 12, w = (Z.w - g) / col, h = Math.min(168, (Z.h - g * (rang - 1)) / rang);
      f.cases.forEach((c, i) => entrer(1 + i * 0.4, () => {
        const b = { x: Z.x + (i % col) * (w + g), y: Z.y + Math.floor(i / col) * (h + g), w: i === n - 1 && n % 2 ? Z.w : w, h };
        pave(b, '#fff'); pave({ x: b.x, y: b.y, w: 9, h: b.h }, TON[c.ton], 4);
        // Six cases : hauteur réduite, tout le texte suit.
        const k = Math.min(1, h / 140);
        ecrire(c.titre.toLocaleUpperCase('fr-FR'), b.x + 24, b.y + h * 0.2, Math.max(13, 17 * k), TON[c.ton], { g: 800, max: b.w - 36 });
        ecrire(c.lieu, b.x + 24, b.y + h * 0.42, Math.max(20, 27 * k), '#2b1a12', { g: 800, max: b.w - 36 });
        ecrire(c.valeur, b.x + 24, b.y + h * 0.75, 46 * k, TON[c.ton], { g: 900, p: TITRE, max: b.w - 36 });
        if (c.detail) ecrire(c.detail, b.x + 24, b.y + h * 0.92, Math.max(12.5, 15 * k), '#7a6658', { g: 600, max: b.w - 36 });
      }));
    } else if (f.froides && f.douces) {
      const w = (Z.w - 20) / 2;
      rangs(f.froides, { x: Z.x, y: Z.y, w, h: Z.h - 44 }, 'tn', 1, 'Les plus froides depuis minuit', 5);
      rangs(f.douces, { x: Z.x + w + 20, y: Z.y, w, h: Z.h - 44 }, null, 1.4, 'Les plus douces en ce moment', 5);
      entrer(3, () => { pave({ x: Z.x, y: Z.y + Z.h - 38, w: Z.w, h: 38 }, OR, 19); ecrire(f.gelees ? `Il a gelé dans ${f.gelees} station${f.gelees > 1 ? 's' : ''} sur ${f.mesurees}` : `Pas de gelée dans les ${f.mesurees} stations`, Z.x + Z.w / 2, Z.y + Z.h - 12, 21, BORDEAUX, { a: 'center', g: 800, max: Z.w - 30 }); });
    } else if (f.liste.length > 1) rangs(f.liste.slice(1), Z, f.mesure!, 1);
    else if (!f.ecart && f.mesurees) entrer(1, () => ecrire(`${f.mesurees} stations de mesure`, Z.x + Z.w / 2, Z.y + Z.h / 2, 30, BORDEAUX, { a: 'center', g: 800, max: Z.w }));

    // Signature, partenaire et source.
    const P = plan.pied;
    ctx.fillStyle = ROUGE;
    senyera(P.x, P.y + 4, 46, 46);
    ecrire('MÉTÉO PAYS CATALAN', P.x + 60, P.y + 38, 32, ROUGE, { g: 900, p: TITRE, max: decor.partenaire ? P.w * 0.52 : P.w - 60 - (f.provisoire ? 250 : 0) });
    const droite = P.x + P.w;
    if (decor.partenaire) { ecrire('Avec notre partenaire', droite, P.y + 18, 14, '#7a6658', { a: 'right', g: 600 }); ecrire(decor.partenaire, droite, P.y + 42, 23, BORDEAUX, { a: 'right', g: 800, max: P.w * 0.32 }); }
    else if (f.provisoire) { police(800, 17); const w = ctx.measureText('DONNÉES PROVISOIRES').width + 28; pave({ x: droite - w, y: P.y + 10, w, h: 32 }, OR, 16); ecrire('DONNÉES PROVISOIRES', droite - w / 2, P.y + 32, 17, BORDEAUX, { a: 'center', g: 800 }); }
    ecrire(textes.source, P.x, P.y + 72, 14, '#5e4a3c', { g: 600, max: P.w });
    if (plan === PLANS['9x16'] || plan === PLANS['4x5']) senyera(0, H - (mise.id === '9x16' ? 40 : 12), L, mise.id === '9x16' ? 40 : 12);
  };
}
