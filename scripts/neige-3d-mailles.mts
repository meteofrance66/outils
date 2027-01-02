// Mailles SIM de 8 km des Pyrénées, du Pays basque à la Méditerranée, et de leurs alentours, avec l'altitude moyenne de leur relief :
// src/lib/neige-3d/mailles.json ([x, y (Lambert II étendu, hm), latitude, longitude, altitude]). Usage : npx tsx scripts/neige-3d-mailles.mts
// Altitude : relief de l'« ensemble » (PO, Aude, Ariège, 112 m par point) là où il couvre la maille, sinon celui de toute la chaîne (225 m).
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { decoderRelief, pixelMonde, type CadreRelief } from '../src/lib/neige-3d/calcul';

const index = JSON.parse(readFileSync('public/geo/neige-3d/index.json', 'utf8')) as Record<string, CadreRelief>;
const reliefs = ['ensemble', 'chaine'].map((id) => {
  const cadre = index[id];
  return { cadre, alt: decoderRelief(gunzipSync(readFileSync(`public/geo/neige-3d/${id}.bin`)), cadre.l, cadre.h) };
});
const { points } = (await (await fetch('https://data.alertes-meteo.com/neige-sim2-v2/grille.json')).json()) as { points: [number, number, number, number][] };
const mailles: number[][] = [];
for (const [x, y, lat, lon] of points) {
  if (lat < 42.25 || lat > 43.65 || lon < -1.95 || lon > 3.4) continue;
  for (const { cadre, alt } of reliefs) {
    const p = pixelMonde(lat, lon, cadre.z);
    // Moyenne du relief sur 8 km : 71 points de côté au zoom 10, un sur deux ; 37 au zoom 9, tous.
    const k = 2 ** (cadre.z - 10);
    const r = Math.round(35 * k);
    const pas = Math.max(1, Math.round(2 * k));
    let somme = 0;
    let n = 0;
    for (let j = Math.round(p.y - cadre.y) - r; j <= p.y - cadre.y + r; j += pas)
      for (let i = Math.round(p.x - cadre.x) - r; i <= p.x - cadre.x + r; i += pas) {
        if (i < 0 || j < 0 || i >= cadre.l || j >= cadre.h) continue;
        somme += Math.max(0, alt[j * cadre.l + i]);
        n++;
      }
    if (n > 300) {
      mailles.push([x, y, lat, lon, Math.round(somme / n)]);
      break;
    }
  }
}
writeFileSync('src/lib/neige-3d/mailles.json', JSON.stringify(mailles));
console.log(mailles.length, 'mailles, de', Math.min(...mailles.map((m) => m[4])), 'à', Math.max(...mailles.map((m) => m[4])), 'm');
