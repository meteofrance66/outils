/** Géométrie de l'Occitanie pour les cartes saisonnières : lue sur le disque, donc côté serveur seulement. */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { CADRE, DEPS_OCCITANIE, HAUTEUR_CARTE, LARGEUR_CARTE, projeter } from './cfsv2';
import { calculerMasque, type Masque } from './isolignes';

type Anneau = number[][];

type Departement = { code: string; polygones: Anneau[][] };

/** Départements d'Occitanie : polygones [[lon, lat], …] lus dans public/geo/departements.geojson. */
async function departements(): Promise<Departement[]> {
  const brut = JSON.parse(await readFile(path.join(process.cwd(), 'public/geo/departements.geojson'), 'utf8')) as {
    features: { properties: { code: string }; geometry: { type: string; coordinates: Anneau[] | Anneau[][] } }[];
  };
  return brut.features
    .filter((f) => DEPS_OCCITANIE.includes(f.properties.code))
    .map((f) => ({ code: f.properties.code, polygones: (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates) as Anneau[][] }));
}

let masqueEnCours: Promise<Masque> | null = null;

/** Masque terre de la carte de l'Occitanie (un point tous les 4 px) : étiquettes des courbes posées dans la région. */
export function masqueOccitanie(): Promise<Masque> {
  masqueEnCours ??= departements()
    .then((deps) => calculerMasque(deps.flatMap((d) => d.polygones.map((p) => p[0])), CADRE, LARGEUR_CARTE, HAUTEUR_CARTE))
    .catch((e) => {
      masqueEnCours = null;
      throw e;
    });
  return masqueEnCours;
}

/** Tracés SVG des départements d'Occitanie (lu une fois dans public/geo). */
export async function tracesOccitanie(): Promise<{ code: string; d: string }[]> {
  return (await departements())
    .map(({ code, polygones }) => {
      const d = polygones
        .flatMap((anneaux) =>
          anneaux.map((anneau) => {
            let precedent = '';
            const pts: string[] = [];
            for (const [lon, lat] of anneau) {
              const p = projeter(lat, lon);
              const t = `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
              if (t !== precedent) pts.push(t);
              precedent = t;
            }
            return `M${pts.join('L')}Z`;
          })
        )
        .join('');
      return { code, d };
    });
}
