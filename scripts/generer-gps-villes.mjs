// Coordonnées des grandes villes de chaque département (src/lib/carte-meteo/grandes-villes.ts) → public/villes-gps.json : [nom, département, latitude, longitude], par importance dans le département.
// Source : geo.api.gouv.fr (mairie de chaque commune). À relancer si la liste des grandes villes change : npx tsx scripts/generer-gps-villes.mjs
import fs from 'node:fs';
import { GRANDES_VILLES } from '../src/lib/carte-meteo/grandes-villes.ts';
const cle = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const r = await fetch('https://geo.api.gouv.fr/communes?fields=nom,mairie,centre,codeDepartement&format=json');
const communes = new Map((await r.json()).map((c) => [`${c.codeDepartement}|${cle(c.nom)}`, (c.mairie ?? c.centre).coordinates]));
const manque = [];
const liste = Object.entries(GRANDES_VILLES).flatMap(([dep, noms]) => noms.flatMap((nom) => {
  const p = communes.get(`${dep}|${cle(nom)}`);
  if (!p) manque.push(`${nom} (${dep})`);
  return p ? [[nom, dep, Math.round(p[1] * 1000) / 1000, Math.round(p[0] * 1000) / 1000]] : [];
}));
fs.writeFileSync('public/villes-gps.json', JSON.stringify(liste));
console.log(liste.length, 'villes ; absentes :', manque.join(', ') || 'aucune');
