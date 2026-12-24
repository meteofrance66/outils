// Mailles SIM de 8 km des PO, de l'Aude, de l'Ariège et de leurs alentours, avec l'altitude moyenne de leur relief : src/lib/neige-3d/mailles.json
// ([x, y (Lambert II étendu, hm), latitude, longitude, altitude]). Usage : npx tsx scripts/neige-3d-mailles.mts
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { decoderRelief, pixelMonde, type CadreRelief } from '../src/lib/neige-3d/calcul';

const cadre = (JSON.parse(readFileSync('public/geo/neige-3d/index.json', 'utf8')) as Record<string, CadreRelief>).ensemble;
const alt = decoderRelief(gunzipSync(readFileSync('public/geo/neige-3d/ensemble.bin')), cadre.l, cadre.h);
const { points } = (await (await fetch('https://data.alertes-meteo.com/neige-sim2-v2/grille.json')).json()) as { points: [number, number, number, number][] };
const mailles: number[][] = [];
for (const [x, y, lat, lon] of points) {
  if (lat < 42.25 || lat > 43.65 || lon < 0.7 || lon > 3.4) continue;
  const p = pixelMonde(lat, lon, cadre.z);
  // Moyenne du relief sur 8 km (environ 71 points au zoom 10).
  const r = 35;
  let somme = 0;
  let n = 0;
  for (let j = Math.round(p.y - cadre.y) - r; j <= p.y - cadre.y + r; j += 2)
    for (let i = Math.round(p.x - cadre.x) - r; i <= p.x - cadre.x + r; i += 2) {
      if (i < 0 || j < 0 || i >= cadre.l || j >= cadre.h) continue;
      somme += Math.max(0, alt[j * cadre.l + i]);
      n++;
    }
  if (n > 300) mailles.push([x, y, lat, lon, Math.round(somme / n)]);
}
writeFileSync('src/lib/neige-3d/mailles.json', JSON.stringify(mailles));
console.log(mailles.length, 'mailles, de', Math.min(...mailles.map((m) => m[4])), 'à', Math.max(...mailles.map((m) => m[4])), 'm');
