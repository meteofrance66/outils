/**
 * Grandes villes de chaque département (src/lib/carte-meteo/grandes-villes.ts), d'après public/geo/communes.json (trié par population) :
 * le chef-lieu, puis les plus peuplées, sans deux villes d'une même agglomération (Roubaix à côté de Lille).
 * À relancer après generer-communes.mjs : node scripts/generer-grandes-villes.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';

const communes = JSON.parse(readFileSync('public/geo/communes.json', 'utf8'));
const chefs = Object.fromEntries([...readFileSync('src/lib/carte-meteo/chefs-lieux.ts', 'utf8').matchAll(/['"]?(\d\d|2[AB])['"]?:\s*(?:'([^']+)'|"([^"]+)")/g)].map((m) => [m[1], m[2] ?? m[3]]));
const MAX = 12;
const km = (a, b) => Math.hypot((a[2] - b[2]) * Math.cos((a[1] * Math.PI) / 180), a[1] - b[1]) * 111.2;
const lignes = [];
for (const dep of Object.keys(communes).sort()) {
  const liste = communes[dep];
  const lats = liste.map((c) => c[1]);
  const lons = liste.map((c) => c[2]);
  const diagonale = km([0, Math.min(...lats), Math.min(...lons)], [0, Math.max(...lats), Math.max(...lons)]);
  const ecart = Math.min(11, diagonale * 0.09);
  const chef = liste.find((c) => c[0] === chefs[dep]);
  if (!chef) console.warn('Chef-lieu introuvable', dep, chefs[dep]);
  const gardees = chef ? [chef] : [];
  for (const c of liste) {
    if (gardees.length >= MAX) break;
    if (!gardees.includes(c) && gardees.every((g) => km(g, c) >= ecart)) gardees.push(c);
  }
  gardees.sort((a, b) => liste.indexOf(a) - liste.indexOf(b));
  lignes.push(`  '${dep}': ${JSON.stringify(gardees.map((c) => c[0]))},`);
}
writeFileSync(
  'src/lib/carte-meteo/grandes-villes.ts',
  `/**
 * Grandes villes de chaque département, de la plus peuplée à la moins peuplée, une seule par agglomération : affichées en premier sur les
 * cartes d'un département. Fichier écrit par scripts/generer-grandes-villes.mjs.
 */
export const GRANDES_VILLES: Record<string, string[]> = {
${lignes.join('\n')}
};

const cle = (nom: string) =>
  nom
    .normalize('NFD')
    .replace(/[\\u0300-\\u036f]/g, '')
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
const RANGS = new Map(Object.entries(GRANDES_VILLES).map(([dep, noms]) => [dep, new Map(noms.map((nom, i) => [cle(nom), i]))]));

/** Rang d'une grande ville dans son département (0 : la plus peuplée), Infinity pour les autres communes. */
export const rangGrandeVille = (nom: string, dep: string): number => RANGS.get(dep)?.get(cle(nom)) ?? Infinity;
`
);
