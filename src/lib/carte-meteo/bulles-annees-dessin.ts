import type { Habillage, Mise } from './affiche-style';
import { avance, dessinerCadre, type TextesFiche } from './affiche-fiche';
import { casesBulles, extremes, pastilleBulles, type BullesAnnees, type PointAnnee } from './bulles-annees';
import { milliers } from './fiche-climat';
import { pasRond } from './pluie-manque-dessin';

/** Époques, de la plus ancienne (bleu) à la plus récente (rouge) : première année de chacune. */
const EPOQUES = [{ de: 0, nom: 'avant 1960', c: '#5b8fd6' }, { de: 1960, nom: '1960-1989', c: '#7cc4b8' }, { de: 1990, nom: '1990-2009', c: '#f2b23e' }, { de: 2010, nom: 'depuis 2010', c: '#d8412f' }];
const epoque = (a: number) => EPOQUES.findLast((e) => a >= e.de)!;

/** Affiche « Une bulle par année » : la température de gauche à droite, la pluie de bas en haut, la normale en croix ; les bulles arrivent dans l'ordre des années. */
export function dessinerBulles(ctx: CanvasRenderingContext2D, b: BullesAnnees, mise: Mise, hab: Habillage, textes: TextesFiche, ratio: number, instant = Infinity): void {
  dessinerCadre(ctx, {
    cases: casesBulles(b),
    pastille: pastilleBulles(b),
    deuxLignes: true,
    temperature: [0, 0, 0],
    graphe({ t, sombre, carte, bord, ecrire, boite }, g) {
      boite(g, carte, bord);
      const encre = sombre ? '#dfe6f3' : '#3b4252';
      ecrire('Une bulle par année', g.x + 14, g.y + 25, 16, 800, hab.titre, g.w - 28);
      let lx = g.x + 14;
      for (const e of EPOQUES.filter((x) => b.points.some((p) => epoque(p.annee) === x))) {
        ctx.beginPath();
        ctx.arc(lx + 7, g.y + 47, 7, 0, 2 * Math.PI);
        ctx.fillStyle = e.c;
        ctx.fill();
        ecrire(e.nom, lx + 19, g.y + 52, 14, 600, hab.secondaire);
        lx += 19 + ctx.measureText(e.nom).width + 16;
      }

      const ts = b.points.map((p) => p.t);
      const mms = b.points.map((p) => p.mm);
      const [t0, t1] = [Math.min(...ts, b.normale.t), Math.max(...ts, b.normale.t)];
      const [m0, m1] = [Math.min(...mms, b.normale.mm), Math.max(...mms, b.normale.mm)];
      const [mt, mm] = [Math.max(0.2, (t1 - t0) * 0.07), Math.max(10, (m1 - m0) * 0.09)];
      const [x0, x1, y0, y1] = [g.x + 58, g.x + g.w - 16, g.y + g.h - 46, g.y + 68];
      const X = (v: number) => x0 + ((x1 - x0) * (v - t0 + mt)) / (t1 - t0 + 2 * mt);
      const Y = (v: number) => y0 - ((y0 - y1) * (v - m0 + 1.8 * mm)) / (m1 - m0 + 3.6 * mm);
      ctx.lineWidth = 1;
      const trait = (xa: number, ya: number, xb: number, yb: number) => {
        ctx.beginPath();
        ctx.moveTo(xa, ya);
        ctx.lineTo(xb, yb);
        ctx.stroke();
      };
      ctx.strokeStyle = bord;
      const pasMm = pasRond(m1 - m0 + 3.6 * mm);
      for (let v = Math.ceil(Math.max(0, m0 - 1.8 * mm) / pasMm) * pasMm; v <= m1 + 1.8 * mm; v += pasMm) {
        ctx.strokeStyle = bord;
        trait(x0, Y(v), x1, Y(v));
        ecrire(milliers(v), x0 - 8, Y(v) + 5, 14, 600, hab.secondaire, 44, 'right');
      }
      const pasT = t1 - t0 > 6 ? 2 : 1;
      for (let v = Math.ceil((t0 - mt) / pasT) * pasT; v <= t1 + mt; v += pasT) {
        ctx.strokeStyle = bord;
        trait(X(v), y0, X(v), y1);
        ecrire(`${v}°C`.replace('-', '−'), X(v), y0 + 18, 14, 600, hab.secondaire, 60, 'center');
      }
      ecrire('Pluie (mm)', x1, g.y + 25, 14, 700, hab.secondaire, 140, 'right');
      ecrire('Température moyenne →', x1, y0 + 37, 14, 700, hab.secondaire, 240, 'right');

      // La normale coupe le graphique en quatre.
      const [nx, ny] = [X(b.normale.t), Y(b.normale.mm)];
      ctx.strokeStyle = encre;
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 5]);
      trait(nx, y0, nx, y1);
      trait(x0, ny, x1, ny);
      ctx.setLineDash([]);
      ctx.globalAlpha = 0.75;
      ecrire('FRAIS ET PLUVIEUX', x0 + 8, y1 + 15, 13, 800, sombre ? '#8fb9f0' : '#2f6db5', nx - x0 - 14);
      ecrire('CHAUD ET PLUVIEUX', x1 - 8, y1 + 15, 13, 800, sombre ? '#d3a3e0' : '#8a3f9c', x1 - nx - 14, 'right');
      ecrire('FRAIS ET SEC', x0 + 8, y0 - 8, 13, 800, sombre ? '#9fc7bd' : '#3e7c70', nx - x0 - 14);
      ecrire('CHAUD ET SEC', x1 - 8, y0 - 8, 13, 800, sombre ? '#ffab7d' : '#b8480f', x1 - nx - 14, 'right');
      ctx.globalAlpha = 1;

      const nb = b.points.length;
      const r = Math.max(6.5, Math.min(9, 74 / Math.sqrt(nb)));
      const autres = b.points.filter((p) => p !== b.ici);
      b.points.forEach((p, i) => {
        if (p === b.ici) return;
        const a = avance(t, 1 + (i / nb) * 2.6, 0.45);
        if (a <= 0) return;
        ctx.globalAlpha = 0.86;
        ctx.beginPath();
        ctx.arc(X(p.t), Y(p.mm), r * a, 0, 2 * Math.PI);
        ctx.fillStyle = epoque(p.annee).c;
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.strokeStyle = carte;
        ctx.lineWidth = 1.2;
        ctx.stroke();
      });

      // Années écrites : celle choisie, les quatre extrêmes, puis les plus récentes, là où il y a la place.
      const e = extremes(b);
      const nommees = [...new Set<PointAnnee>([b.ici, e.chaude, e.arrosee, e.seche, e.froide, ...autres.slice(-6).reverse()])];
      const R = r * 1.9;
      const poses: { x: number; y: number; w: number; h: number }[] = [{ x: X(b.ici.t) - R, y: Y(b.ici.mm) - R, w: 2 * R, h: 2 * R }];
      const touche = (p: (typeof poses)[number], q: (typeof poses)[number]) => p.x < q.x + q.w && p.x + p.w > q.x && p.y < q.y + q.h && p.y + p.h > q.y;
      nommees.forEach((p, k) => {
        const ici = p === b.ici;
        const [cx, cy, taille, rayon] = [X(p.t), Y(p.mm), ici ? 22 : 14, ici ? R : r];
        const [w, h] = [taille * 2.5, taille * 0.95];
        const d = rayon + 4;
        const places = [[cx + d, cy - h / 2], [cx - d - w, cy - h / 2], [cx - w / 2, cy - d - h], [cx - w / 2, cy + d], [cx + d * 0.6, cy - d - h * 0.6], [cx - d * 0.6 - w, cy - d - h * 0.6], [cx + d * 0.6, cy + d * 0.5], [cx - d * 0.6 - w, cy + d * 0.5]]
          .map(([x, y]) => ({ x, y, w, h }))
          .filter((z) => z.x > x0 + 2 && z.x + w < x1 - 2 && z.y > y1 + 1 && z.y + h < y0 - 1 && !poses.some((q) => touche(z, q)))
          .map((z) => ({ z, genes: autres.filter((q) => q !== p && touche(z, { x: X(q.t) - r, y: Y(q.mm) - r, w: 2 * r, h: 2 * r })).length }))
          .sort((u, v) => u.genes - v.genes);
        // Une année récente ne recouvre aucune autre bulle ; les extrêmes et l'année choisie sont toujours écrites.
        const place = places[0];
        if (!place || (k > 4 && place.genes)) return;
        poses.push(place.z);
        const a = ici ? avance(t, 3.9, 0.6) : avance(t, 1.3 + (b.points.indexOf(p) / nb) * 2.6, 0.5);
        if (a <= 0) return;
        ctx.globalAlpha = a;
        ctx.textAlign = 'center';
        ctx.lineJoin = 'round';
        ctx.lineWidth = 4;
        ctx.strokeStyle = carte;
        ecrire('', 0, 0, taille, 900, encre, Infinity, 'center');
        const [tx, ty] = [place.z.x + w / 2, place.z.y + h * 0.86];
        ctx.strokeText(String(p.annee), tx, ty);
        ecrire(String(p.annee), tx, ty, taille, 900, ici ? hab.titre : encre, Infinity, 'center');
        ctx.globalAlpha = 1;
      });

      const a = avance(t, 3.7, 0.6);
      if (a > 0) {
        ctx.beginPath();
        ctx.arc(X(b.ici.t), Y(b.ici.mm), R * a, 0, 2 * Math.PI);
        ctx.fillStyle = epoque(b.annee).c;
        ctx.fill();
        ctx.strokeStyle = sombre ? '#ffffff' : '#1b1f2a';
        ctx.lineWidth = 3;
        ctx.stroke();
      }
    },
  }, mise, hab, textes, ratio, instant);
}
