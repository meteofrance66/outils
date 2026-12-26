// Stations qui portent le nom d'une commune → src/lib/carte-meteo/lieux-stations.json : { département: { nom normalisé: [nom écrit comme il faut, latitude, longitude du bourg] } }.
// Sur les cartes, le point est posé sur la ville nommée et non sur l'aéroport voisin (Perpignan, Orléans, Bastia…). Stations lues dans l'API publique d'outils ; communes de public/geo/communes.json.
// À relancer si Météo-France ajoute des stations : node scripts/generer-lieux-stations.mjs
import fs from 'node:fs';
const API = 'https://outils.alertes-meteo.com/api/carte-meteo/observations-temperature/?';
const VUES = ['mode=maxi', 'mode=mini', 'mode=direct', 'mode=maxi&jour=-1', 'mode=maxi&grandeur=pluie', 'mode=maxi&grandeur=rafales', 'mode=maxi&grandeur=soleil', 'mode=maxi&depuis=gel', 'mode=maxi&depuis=pluie', 'mode=maxi&ecart=tx', 'mode=maxi&bilan=mois', 'mode=maxi&bilan=record-mois', 'mode=mini&bilan=record-jour', ...[1965, 1985, 1999, 2010, 2022].map((a) => `mode=maxi&passe=${a}-01-15`)];
const cle = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().replace(/\bst\b/g, 'saint').replace(/\bste\b/g, 'sainte');
const km = (a, b, c, d) => Math.hypot((a - c) * 111.2, (b - d) * 111.2 * Math.cos((a * Math.PI) / 180));
const communes = JSON.parse(fs.readFileSync('public/geo/communes.json'));
const index = new Map();
for (const [dep, liste] of Object.entries(communes)) for (const [nom, lat, lon] of liste) (index.get(`${dep}|${cle(nom)}`) ?? index.set(`${dep}|${cle(nom)}`, []).get(`${dep}|${cle(nom)}`)).push([nom, lat, lon]);
const sortie = {};
const vues = await Promise.all(VUES.map(async (v) => {
  const r = await fetch(API + v, { headers: { 'Accept-Encoding': 'identity' } }).catch(() => null);
  const stations = r?.ok ? ((await r.json()).stations ?? []) : [];
  console.log(v, stations.length);
  return stations;
}));
for (const s of vues.flat()) {
  if (!s.dep || !s.nom) continue;
  const lieu = (index.get(`${s.dep}|${cle(s.nom)}`) ?? []).map((c) => ({ c, d: km(s.lat, s.lon, c[1], c[2]) })).sort((a, b) => a.d - b.d)[0];
  if (lieu && lieu.d <= 20) (sortie[s.dep] ??= {})[cle(s.nom)] = lieu.c;
}
const trie = Object.fromEntries(Object.keys(sortie).sort().map((d) => [d, Object.fromEntries(Object.entries(sortie[d]).sort(([a], [b]) => (a < b ? -1 : 1)))]));
fs.writeFileSync('src/lib/carte-meteo/lieux-stations.json', JSON.stringify(trie));
console.log(Object.values(trie).reduce((t, d) => t + Object.keys(d).length, 0), 'lieux');
