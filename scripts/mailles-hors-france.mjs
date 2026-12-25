// Carrés de la grille SIM de Météo-France (8 km) entièrement hors de France : la grille déborde sur la Suisse, l'Allemagne, la Belgique…
// et le calcul du VPS les rattache au département le plus proche. Le site les écarte des moyennes et des parts du territoire.
// node scripts/mailles-hors-france.mjs  → src/lib/carte-meteo/mailles-hors-france.json : { y: [x, …] } (Lambert II étendu, hm)
// À refaire seulement si Météo-France change sa grille.
import { readFileSync, writeFileSync } from 'node:fs';

const { points } = await (await fetch('https://data.alertes-meteo.com/sols-sim2/grille.json')).json();
const geo = JSON.parse(readFileSync('public/geo/departements.geojson', 'utf8'));
const polygones = geo.features
  .flatMap((f) => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates))
  .map((anneaux) => {
    const [xs, ys] = [0, 1].map((k) => anneaux[0].map((p) => p[k]));
    return { anneaux, b: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] };
  });
const enFrance = (x, y) =>
  polygones.some(({ anneaux, b }) => {
    if (x < b[0] || x > b[2] || y < b[1] || y > b[3]) return false;
    let dedans = false;
    for (const a of anneaux) for (let i = 0, j = a.length - 1; i < a.length; j = i++) if (a[i][1] > y !== a[j][1] > y && x < ((a[j][0] - a[i][0]) * (y - a[i][1])) / (a[j][1] - a[i][1]) + a[i][0]) dedans = !dedans;
    return dedans;
  });
// 25 points par carré ; à cette échelle, des degrés suffisent (4 km = 0,036° de latitude).
const PAS = [-0.95, -0.5, 0, 0.5, 0.95];
const sortie = {};
let n = 0;
for (const [x, y, lat, lon] of points) {
  const [dLat, dLon] = [0.036, 0.036 / Math.cos((lat * Math.PI) / 180)];
  if (PAS.some((u) => PAS.some((v) => enFrance(lon + u * dLon, lat + v * dLat)))) continue;
  (sortie[y] ??= []).push(x);
  n++;
}
writeFileSync('src/lib/carte-meteo/mailles-hors-france.json', `${JSON.stringify(sortie)}\n`);
console.log(`${n} carrés hors de France sur ${points.length}`);
