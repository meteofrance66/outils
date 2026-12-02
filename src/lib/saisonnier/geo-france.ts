/** Contours simplifiés des départements métropolitains (public/geo/departements-simplifies.json), projetés pour la carte de France : côté serveur seulement. */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { CADRE_FR, HAUTEUR_FR, LARGEUR_FR, projeterFrance, type EcheanceFrance, type SaisonnierFrance } from './france';
import type { Masque } from './isolignes';

export async function tracesFrance(): Promise<{ code: string; d: string }[]> {
  const brut = JSON.parse(await readFile(path.join(process.cwd(), 'public/geo/departements-simplifies.json'), 'utf8')) as Record<string, number[][][]>;
  return Object.entries(brut).map(([code, anneaux]) => ({
    code,
    d: anneaux
      .map((anneau) => {
        const pts = anneau.map(([lon, lat]) => {
          const p = projeterFrance(lat, lon);
          return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
        });
        return `M${pts.join('L')}Z`;
      })
      .join(''),
  }));
}

type Anneau = number[][];

async function contours(): Promise<Anneau[]> {
  const brut = JSON.parse(await readFile(path.join(process.cwd(), 'public/geo/departements-simplifies.json'), 'utf8')) as Record<string, Anneau[]>;
  return Object.values(brut).flat();
}

function dansAnneau(lat: number, lon: number, anneau: Anneau) {
  let dedans = false;
  for (let i = 0, j = anneau.length - 1; i < anneau.length; j = i++) {
    const [xi, yi] = anneau[i];
    const [xj, yj] = anneau[j];
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) dedans = !dedans;
  }
  return dedans;
}

/** Mailles dont le centre est sur la France : seules celles-là portent une valeur écrite sur la carte (pas les mailles en mer ou à l'étranger). */
export async function etiquettesFrance(donnees: SaisonnierFrance): Promise<SaisonnierFrance> {
  const anneaux = await contours();
  const avecEtiquettes = (e: EcheanceFrance): EcheanceFrance => ({ ...e, etiquettes: e.cellules.filter((c) => anneaux.some((a) => dansAnneau(c[0], c[1], a))).map((c) => `${c[0]}-${c[1]}`) });
  return {
    ...donnees,
    hebdo: donnees.hebdo.map(avecEtiquettes),
    mensuel: donnees.mensuel.map(avecEtiquettes),
  };
}

let masqueEnCours: Promise<Masque> | null = null;

/** Masque terre de la carte de France (un point tous les 4 px, un bit chacun) : les étiquettes des courbes sont posées sur terre. */
export function masqueFrance(): Promise<Masque> {
  masqueEnCours ??= (async () => {
    const anneaux = await contours();
    const boites = anneaux.map((a) => {
      const lons = a.map((p) => p[0]);
      const lats = a.map((p) => p[1]);
      return [Math.min(...lons), Math.max(...lons), Math.min(...lats), Math.max(...lats)];
    });
    const pas = 4;
    const nx = Math.ceil(LARGEUR_FR / pas) + 1;
    const ny = Math.ceil(HAUTEUR_FR / pas) + 1;
    const octets = new Uint8Array(Math.ceil((nx * ny) / 8));
    for (let l = 0; l < ny; l++)
      for (let k = 0; k < nx; k++) {
        const lon = CADRE_FR.ouest + ((k * pas) / LARGEUR_FR) * (CADRE_FR.est - CADRE_FR.ouest);
        const lat = CADRE_FR.nord - ((l * pas) / HAUTEUR_FR) * (CADRE_FR.nord - CADRE_FR.sud);
        const terre = anneaux.some((a, i) => {
          const b = boites[i];
          return lon >= b[0] && lon <= b[1] && lat >= b[2] && lat <= b[3] && dansAnneau(lat, lon, a);
        });
        if (terre) octets[(l * nx + k) >> 3] |= 1 << ((l * nx + k) & 7);
      }
    return { pas, nx, ny, bits: Buffer.from(octets).toString('base64') };
  })().catch((e) => {
    masqueEnCours = null;
    throw e;
  });
  return masqueEnCours;
}
