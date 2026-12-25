import type { Habillage, Mise } from './affiche-style';
import { avance, css, dessinerCadre, encreSur, hex, TONS, type TextesFiche } from './affiche-fiche';
import { degres, type RecordClimat } from './fiche-climat';
import { casesHistoire, NOMS_MESURES, pastilleHistoire, type HistoireStation, type Mesure } from './histoire-station';

const COULEURS: Record<Mesure, string> = { temperature: TONS.chaleur, pluie: TONS.pluie, soleil: TONS.soleil, vent: TONS.vent, humidite: TONS.gel, pression: '#8a5aa8' };
/** Du plus froid au plus chaud. */
const ECHELLE = ['#2f6db5', '#9cc3e6', '#f6e3b4', '#f0924c', '#c5281c'].map(hex);
function teinte(k: number): string {
  const x = Math.max(0, Math.min(0.9999, k)) * (ECHELLE.length - 1);
  const [a, b] = [ECHELLE[Math.floor(x)], ECHELLE[Math.floor(x) + 1]];
  return css(a.map((v, i) => v + (b[i] - v) * (x % 1)));
}
/** Date en années : 1924,8. */
const enAnnees = (d: string) => Number(d.slice(0, 4)) + (d.length > 4 ? (Number(d.slice(5, 7)) - 1) / 12 + (Number(d.slice(8, 10)) - 1) / 365 : 0.5);

/** Range des étiquettes sur deux rangs, au plus près de leur date et sans se toucher : la répartition qui les écarte le moins. */
export function rangerEpingles(l: { x: number; w: number }[], x0: number, x1: number): { x: number; rang: number }[] {
  let mieux: { x: number; rang: number }[] = [];
  let cout = Infinity;
  for (let choix = 0; choix < 2 ** l.length; choix++) {
    const places = l.map((e, i) => ({ x: Math.max(x0, Math.min(x1 - e.w, e.x - e.w / 2)), rang: (choix >> i) & 1 }));
    for (const rang of [0, 1]) {
      const ids = l.map((_, i) => i).filter((i) => places[i].rang === rang).sort((a, b) => l[a].x - l[b].x);
      ids.forEach((i, k) => k && (places[i].x = Math.max(places[i].x, places[ids[k - 1]].x + l[ids[k - 1]].w + 6)));
      let limite = x1;
      for (const i of ids.reverse()) {
        places[i].x = Math.min(places[i].x, limite - l[i].w);
        limite = places[i].x - 6;
      }
    }
    const c = places.reduce((s, p, i) => s + Math.abs(p.x + l[i].w / 2 - l[i].x) + p.rang * 4, 0);
    if (c < cout) [mieux, cout] = [places, c];
  }
  return mieux;
}

/** Affiche « Histoire d'une station » : une frise, avec la température de chaque année, les records épinglés à leur date et la durée de chaque mesure. */
export function dessinerHistoire(ctx: CanvasRenderingContext2D, h: HistoireStation, mise: Mise, hab: Habillage, textes: TextesFiche, ratio: number, instant = Infinity): void {
  dessinerCadre(ctx, {
    cases: casesHistoire(h),
    pastille: pastilleHistoire(h),
    deuxLignes: true,
    temperature: [0, 0, 0],
    graphe({ t, sombre, carte, bord, ecrire, boite }, g) {
      boite(g, carte, bord);
      const encre = sombre ? '#dfe6f3' : '#3b4252';
      const [d0, d1] = [enAnnees(h.depuis), enAnnees(h.fin || h.au)];
      const [x0, x1] = [g.x + 112, g.x + g.w - 18];
      const X = (a: number) => x0 + ((x1 - x0) * (a - d0)) / (d1 - d0);
      const bas = g.y + g.h - 30;
      const pas = h.mesures.length > 4 ? 21 : 25;
      const hautBandes = bas - h.mesures.length * pas - 4;
      const basBarres = hautBandes - 14;
      const hautBarres = g.y + 96;
      const trait = (xa: number, ya: number, xb: number, yb: number) => {
        ctx.beginPath();
        ctx.moveTo(xa, ya);
        ctx.lineTo(xb, yb);
        ctx.stroke();
      };
      ecrire('Température de chaque année et records', g.x + 14, g.y + 25, 16, 800, hab.titre, g.w - (h.deplacements.length ? 230 : 28));

      // Décennies.
      const duree = d1 - d0;
      const pasAn = duree > 110 ? 20 : duree > 25 ? 10 : 5;
      for (let a = Math.ceil(d0 / pasAn) * pasAn; a <= d1; a += pasAn) {
        ctx.strokeStyle = bord;
        ctx.lineWidth = 1;
        trait(X(a), hautBarres, X(a), bas);
        ecrire(String(a), Math.min(X(a), x1 - 14), bas + 19, 14, 600, hab.secondaire, 60, 'center');
      }

      // Température de chaque année.
      const ts = h.annees.map((x) => x.t);
      const [t0, t1] = [Math.min(...ts), Math.max(...ts)];
      const Y = (v: number) => basBarres - (basBarres - hautBarres) * (0.22 + (0.78 * (v - t0)) / (t1 - t0 || 1));
      const larg = (x1 - x0) / duree;
      h.annees.forEach(({ annee, t: v }, i) => {
        const a = avance(t, 0.9 + (i / h.annees.length) * 2.4, 0.5);
        if (a <= 0) return;
        const [xa, xb] = [Math.max(x0, X(annee)), Math.min(x1, X(annee + 1))];
        ctx.fillStyle = teinte((v - t0) / (t1 - t0 || 1));
        ctx.fillRect(xa, basBarres - (basBarres - Y(v)) * a, Math.max(1, xb - xa - Math.min(1.2, larg * 0.18)), (basBarres - Y(v)) * a);
      });
      if (ts.length) {
        ecrire(degres(t1), x0 - 8, hautBarres + 6, 14, 700, hab.secondaire, 92, 'right');
        ecrire('la plus chaude', x0 - 8, hautBarres + 21, 12.5, 600, hab.secondaire, 92, 'right');
        if (Y(t0) - hautBarres > 34) {
          ecrire(degres(t0), x0 - 8, Y(t0) + 5, 14, 700, hab.secondaire, 92, 'right');
          if (basBarres - Y(t0) > 14) ecrire('la plus froide', x0 - 8, Y(t0) + 19, 12.5, 600, hab.secondaire, 92, 'right');
        }
      } else ecrire('Pas d’année entière mesurée', (x0 + x1) / 2, (hautBarres + basBarres) / 2, 15, 600, hab.secondaire, x1 - x0, 'center');

      // Ce que la station mesure, et depuis quand.
      h.mesures.forEach(({ mesure, periodes }, k) => {
        const y = hautBandes + k * pas;
        ecrire(NOMS_MESURES[mesure], x0 - 8, y + pas / 2 + 4, 14, 700, encre, 94, 'right');
        const fin = d0 + duree * avance(t, 1.6 + k * 0.2, 1.8);
        for (const [d, f] of periodes) {
          const [a, b] = [Math.max(d0, enAnnees(d)), Math.min(fin, f ? enAnnees(f) : d1)];
          if (b <= a) continue;
          const w = Math.max(2, X(b) - X(a));
          boite({ x: X(a), y: y + 4, w, h: pas - 8 }, COULEURS[mesure], null, 4);
          const debut = d.slice(0, 4);
          ctx.font = '800 12.5px \'Inter Meteo\', Inter, sans-serif';
          if (w > ctx.measureText(debut).width + 14) ecrire(debut, X(a) + 6, y + pas / 2 + 4.5, 12.5, 800, encreSur(hex(COULEURS[mesure])));
        }
      });

      // Déplacements de la station.
      const ad = avance(t, 3.4, 0.6);
      if (h.deplacements.length && ad > 0) {
        ctx.globalAlpha = ad;
        ctx.strokeStyle = encre;
        ctx.lineWidth = 1.8;
        ctx.setLineDash([5, 4]);
        for (const [d] of h.deplacements) trait(X(enAnnees(d)), hautBarres, X(enAnnees(d)), hautBandes);
        const lx = g.x + g.w - 14;
        ecrire('station déplacée', lx, g.y + 25, 14, 600, hab.secondaire, 130, 'right');
        const w = ctx.measureText('station déplacée').width;
        trait(lx - w - 30, g.y + 20, lx - w - 8, g.y + 20);
        ctx.setLineDash([]);
        ctx.globalAlpha = 1;
      }

      // Records épinglés à leur date : sur deux rangs, sans se toucher.
      const r = h.records;
      const epingles: { rec: RecordClimat; texte: string; c: string }[] = [
        { rec: r.chaud, texte: degres(r.chaud.v), c: TONS.chaleur }, { rec: r.froid, texte: degres(r.froid.v), c: TONS.gel }, { rec: r.pluie, texte: `${Math.round(r.pluie.v)} mm`, c: TONS.pluie },
        ...(r.rafale ? [{ rec: r.rafale, texte: `${Math.round(r.rafale.v)} km/h`, c: TONS.vent }] : []),
      ];
      const placees = epingles.filter((e) => enAnnees(e.rec.date) >= d0 && enAnnees(e.rec.date) <= d1 + 1).sort((a, b) => a.rec.date.localeCompare(b.rec.date)).map((e) => {
        ctx.font = '800 14px \'Inter Meteo\', Inter, sans-serif';
        return { ...e, x: Math.min(x1, X(enAnnees(e.rec.date))), w: ctx.measureText(e.texte).width + 16 };
      });
      const rangees = rangerEpingles(placees, x0, x1);
      placees.forEach((e, i) => {
        const { x, rang: k } = rangees[i];
        const a = avance(t, 3.8 + i * 0.25, 0.4);
        if (a <= 0) return;
        const y = g.y + 38 + k * 27;
        ctx.globalAlpha = a;
        ctx.strokeStyle = e.c;
        ctx.lineWidth = 2;
        trait(Math.max(x + 5, Math.min(x + e.w - 5, e.x)), y + 22, e.x, hautBarres + 4);
        ctx.beginPath();
        ctx.arc(e.x, hautBarres + 6, 4.5, 0, 2 * Math.PI);
        ctx.fillStyle = e.c;
        ctx.fill();
        ctx.strokeStyle = carte;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        boite({ x, y, w: e.w, h: 23 }, e.c, carte, 11);
        ecrire(e.texte, x + e.w / 2, y + 16.5, 14, 800, encreSur(hex(e.c)), Infinity, 'center');
        ctx.globalAlpha = 1;
      });
    },
  }, mise, hab, textes, ratio, instant);
}
