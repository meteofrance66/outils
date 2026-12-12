/** Contours communaux compacts (public/climat/eau-qui-manque/france.json et dep/XX.json) : décodage et dessin sur canvas. */
import type { Boite } from '@/lib/carte-meteo/projection-france';

export interface FichierContours {
  /** Pas de quantification : coordonnées monde × q. */
  q: number;
  communes: Record<string, number[][]>;
  arretes?: [string, string | null, number, string, string | null][];
}

export interface ContourCommune {
  code: string;
  /** Anneaux en coordonnées monde (x, y à plat). */
  anneaux: Float32Array[];
  boite: Boite;
}

export function decoder(f: FichierContours): ContourCommune[] {
  return Object.entries(f.communes).map(([code, anneaux]) => {
    const boite: Boite = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
    const out = anneaux.map((a) => {
      const t = new Float32Array(a.length);
      let x = 0;
      let y = 0;
      for (let i = 0; i < a.length; i += 2) {
        x += a[i];
        y += a[i + 1];
        const wx = x / f.q;
        const wy = y / f.q;
        t[i] = wx;
        t[i + 1] = wy;
        if (wx < boite.minX) boite.minX = wx;
        if (wx > boite.maxX) boite.maxX = wx;
        if (wy < boite.minY) boite.minY = wy;
        if (wy > boite.maxY) boite.maxY = wy;
      }
      return t;
    });
    return { code, anneaux: out, boite };
  });
}

/** Ajoute les anneaux d'une commune à un chemin (coordonnées monde). */
export function tracer(p: Path2D | CanvasRenderingContext2D, c: ContourCommune) {
  for (const a of c.anneaux) {
    p.moveTo(a[0], a[1]);
    for (let i = 2; i < a.length; i += 2) p.lineTo(a[i], a[i + 1]);
    p.closePath();
  }
}

const chemins = new WeakMap<ContourCommune, Path2D>();

/**
 * Chemin d'une commune, construit une seule fois : le reconstruire point par point à chaque redessin (35 000 communes) figeait la page.
 * Les chemins par classe s'assemblent ensuite avec addPath, bien plus rapide.
 */
export function cheminDe(c: ContourCommune): Path2D {
  let p = chemins.get(c);
  if (!p) {
    p = new Path2D();
    tracer(p, c);
    chemins.set(c, p);
  }
  return p;
}

const caches = new Map<string, Promise<ContourCommune[]>>();
const arretes = new Map<string, FichierContours['arretes']>();

/** Contours de la France (1000 m) ou d'un département (100 m), chargés une fois par page. */
export function chargerContoursCommunes(dep?: string): Promise<ContourCommune[]> {
  const url = dep ? `/climat/eau-qui-manque/dep/${dep}.json` : '/climat/eau-qui-manque/france.json';
  let p = caches.get(url);
  if (!p) {
    p = fetch(url)
      .then((r) => {
        if (!r.ok) throw new Error(`contours : HTTP ${r.status}`);
        return r.json() as Promise<FichierContours>;
      })
      .then((f) => {
        if (dep) arretes.set(dep, f.arretes ?? []);
        return decoder(f);
      });
    p.catch(() => caches.delete(url));
    caches.set(url, p);
  }
  return p;
}

/** Arrêtés du département (après `chargerContoursCommunes(dep)`) : [début, fin, niveau max, numéro, PDF]. */
export const arretesDuDepartement = (dep: string) => arretes.get(dep) ?? null;
