import type { Habillage, Mise } from './affiche-style';
import { dessinerCadre, type TextesFiche } from './affiche-fiche';
import { dessinerCarteSim, preparerCarteSim, type EchelleSim, type FondSim } from './carte-sim-dessin';
import { CARTES_CIEL } from './ciel-gris-dessin';
import type { CasesClimat } from './fiche-climat';
import { PERIODES } from './jours-sans-degel';

/** Deux cartes SIM2 côte à côte, mêmes couleurs : 1961-1990 et 1996-2025 (gelées, pluies extrêmes). `sous` : ligne sous chaque période. */
export function dessinateurDeuxPeriodes(p: { lat: number[]; lon: number[]; avant: (number | null)[]; apres: (number | null)[]; echelle: EchelleSim; cases: CasesClimat; sous: [string, string]; fond: FondSim; departements: string[] | null }) {
  const options = p.departements ? { departements: p.departements } : {};
  const cartes = [p.avant, p.apres].map((v) => preparerCarteSim(p.lat, p.lon, v, p.echelle, p.fond, null, null, options));
  return (ctx: CanvasRenderingContext2D, mise: Mise, hab: Habillage, textes: TextesFiche, ratio: number, instant = Infinity) => {
    const bloc = CARTES_CIEL[mise.id === 'print' ? '4x5' : mise.id];
    dessinerCadre(ctx, {
      cases: p.cases, pastille: `${PERIODES[0][0]} → ${PERIODES[1][1]}`, temperature: [18, 61, 122], sansJours: true, deuxLignes: true,
      graphe: (o) => {
        const ecart = 12;
        const w = (bloc.w - ecart) / 2;
        cartes.forEach((carte, k) => {
          const g = { x: bloc.x + k * (w + ecart), y: bloc.y + 44, w, h: bloc.h - 44 };
          o.ecrire(`${PERIODES[k][0]}-${PERIODES[k][1]}`, g.x + 4, bloc.y + 20, 20, 900, o.hab.titre, w - 8);
          o.ecrire(p.sous[k], g.x + 4, bloc.y + 39, 14, 600, o.hab.secondaire, w - 8);
          dessinerCarteSim(o, g, carte, []);
        });
      },
    }, mise, hab, textes, ratio, instant);
  };
}
