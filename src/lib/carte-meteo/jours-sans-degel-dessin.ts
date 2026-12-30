import type { Habillage, Mise } from './affiche-style';
import { dessinerCadre, type TextesFiche } from './affiche-fiche';
import { dessinerCarteSim, preparerCarteSim, type FondSim } from './carte-sim-dessin';
import { CARTES_CIEL } from './ciel-gris-dessin';
import { ECHELLES_GEL, PERIODES, casesSansDegel, type BilanSansDegel, type FichierSansDegel } from './jours-sans-degel';

/** Affiche « … perd ses jours sans dégel » : la carte de 1961-1990 et celle de 1996-2025, côte à côte, mêmes couleurs. */
export function dessinateurSansDegel(f: FichierSansDegel, b: BilanSansDegel, fond: FondSim, departements: string[] | null) {
  const echelle = ECHELLES_GEL[b.sorte];
  const options = departements ? { departements } : {};
  const cartes = [b.avant, b.apres].map((v) => preparerCarteSim(f.lat, f.lon, v, echelle, fond, null, null, options));
  const moyennes = [b.moyenneAvant, b.moyenneApres];
  const cases = casesSansDegel(b);
  return (ctx: CanvasRenderingContext2D, mise: Mise, hab: Habillage, textes: TextesFiche, ratio: number, instant = Infinity) => {
    const bloc = CARTES_CIEL[mise.id === 'print' ? '4x5' : mise.id];
    dessinerCadre(ctx, {
      cases, pastille: `${PERIODES[0][0]} → ${PERIODES[1][1]}`, temperature: [18, 61, 122], sansJours: true, deuxLignes: true,
      graphe: (o) => {
        const ecart = 12;
        const w = (bloc.w - ecart) / 2;
        cartes.forEach((carte, k) => {
          const g = { x: bloc.x + k * (w + ecart), y: bloc.y + 44, w, h: bloc.h - 44 };
          o.ecrire(`${PERIODES[k][0]}-${PERIODES[k][1]}`, g.x + 4, bloc.y + 20, 20, 900, o.hab.titre, w - 8);
          o.ecrire(`${moyennes[k].toFixed(1).replace('.', ',')} jours en moyenne`, g.x + 4, bloc.y + 39, 14, 600, o.hab.secondaire, w - 8);
          dessinerCarteSim(o, g, carte, []);
        });
      },
    }, mise, hab, textes, ratio, instant);
  };
}
