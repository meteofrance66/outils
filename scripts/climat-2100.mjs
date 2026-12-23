// Prépare les projections climatiques par commune (outil « Ma commune en 2100 »), un fichier par département.
// Source : médiane multi-modèles (Q50) DRIAS TRACC-2023, point de grille de 8 km le plus proche de chaque commune, calculée par le
// dépôt changement-climatique (scripts/build_fiche.py). Valeurs : 1976-2005, 2030, 2050, 2100.
// Usage : node scripts/climat-2100.mjs <dossier changement-climatique/assets/data>
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

/** Même ordre que CHAMPS_2100 (src/lib/climat-2100/donnees.ts). */
const CHAMPS = ['TMm_yr', 'TXm_seas_JJA', 'TX30D_yr', 'TX35D_yr', 'TR_yr', 'RR_yr', 'RR_seas_DJF', 'RR_seas_JJA', 'Rx1d_yr', 'SWI04_yr', 'IFM40_yr'];
const source = process.argv[2];
if (!source) throw new Error('Dossier source manquant');
const lire = (f) => JSON.parse(readFileSync(path.join(source, f), 'utf8'));
const { vars, points } = lire('fiche_points.json');
const indices = CHAMPS.map((c) => {
  const i = vars.indexOf(c);
  if (i < 0) throw new Error(`Indicateur absent : ${c}`);
  return i;
});
const deps = new Map();
for (const commune of lire('fiche_communes.json')) {
  const dep = commune[0].slice(0, 2);
  const d = deps.get(dep) ?? deps.set(dep, { communes: [], points: {} }).get(dep);
  d.communes.push(commune);
  d.points[commune[2]] ??= points[commune[2]].map((periode) => indices.map((i) => periode[i]));
}
const sortie = 'public/climat/2100';
mkdirSync(sortie, { recursive: true });
for (const [dep, d] of deps) writeFileSync(path.join(sortie, `${dep}.json`), JSON.stringify(d));
console.log(deps.size, 'départements');
