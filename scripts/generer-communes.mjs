/**
 * Communes de métropole pour le choix des villes des cartes : public/geo/communes.json, { département : [nom, latitude, longitude, altitude][] },
 * de la plus peuplée à la moins peuplée. Position : mairie (geo.api.gouv.fr) ; altitude : RGE ALTI de l'IGN (data.geopf.fr).
 * À relancer si besoin : node scripts/generer-communes.mjs
 */
import { writeFileSync } from 'node:fs';

const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
async function json(url) {
  for (let essai = 0; ; essai++) {
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.json();
    } catch (e) {
      if (essai >= 6) throw e;
      await attendre(1500 * (essai + 1));
    }
  }
}

const brut = await json('https://geo.api.gouv.fr/communes?fields=nom,population,mairie,centre,codeDepartement&format=json');
const communes = brut
  .filter((c) => /^(\d\d|2[AB])$/.test(c.codeDepartement) && (c.mairie ?? c.centre))
  .map((c) => {
    const [lon, lat] = (c.mairie ?? c.centre).coordinates;
    return { nom: c.nom, dep: c.codeDepartement, pop: c.population ?? 0, lat, lon, alt: 0 };
  });
const LOT = 150;
let sansAltitude = 0;
for (let i = 0; i < communes.length; i += LOT) {
  const lot = communes.slice(i, i + LOT);
  const { elevations } = await json(
    `https://data.geopf.fr/altimetrie/1.0/calcul/alti/rest/elevation.json?lon=${lot.map((c) => c.lon.toFixed(4)).join('|')}&lat=${lot.map((c) => c.lat.toFixed(4)).join('|')}&resource=ign_rge_alti_wld&zonly=true`
  );
  if (elevations.length !== lot.length) throw new Error('Altitudes incomplètes');
  lot.forEach((c, k) => {
    if (elevations[k] > -100) c.alt = Math.round(elevations[k]);
    else sansAltitude++;
  });
  await attendre(220);
}
const sortie = {};
for (const c of communes.sort((a, b) => b.pop - a.pop)) (sortie[c.dep] ??= []).push([c.nom, Number(c.lat.toFixed(3)), Number(c.lon.toFixed(3)), c.alt]);
writeFileSync('public/geo/communes.json', JSON.stringify(sortie));
console.log(`${communes.length} communes, ${Object.keys(sortie).length} départements, ${sansAltitude} sans altitude`);
