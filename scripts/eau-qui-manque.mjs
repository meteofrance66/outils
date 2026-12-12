/**
 * Prépare les données de « L'eau qui manque » (historique des restrictions d'eau, commune par commune) à partir de VigiEau.
 *
 * Usage :
 *   tar -xOf historique-communes.zip | node scripts/eau-qui-manque.mjs <dossier des sources> <date de mise à jour AAAA-MM-JJ>
 *
 * Sources attendues dans <dossier> (voir la page de l'outil pour les adresses) :
 *   - historique-communes.zip lu sur l'entrée standard : niveau maximal quotidien par commune et par ressource (VigiEau,
 *     « Historique Communes ») ;
 *   - arretes-AAAA.csv, arretes.csv : arrêtés de restriction (VigiEau), pour la date de début de couverture de chaque département
 *     et la liste des arrêtés par département ;
 *   - v_commune_2026.csv, v_mvt_commune_2026.csv : Code officiel géographique 2026 (Insee), référentiel des communes ;
 *   - communes-1000m-2026.geojson.gz, communes-100m-2026.geojson.gz : contours communaux simplifiés (Etalab, COG 2026) ;
 *   - partage-communes.json : communes recoupées par plusieurs zones d'alerte d'un même type (zones-communes.py) ;
 *   - population.json : population des communes (geo.api.gouv.fr).
 *
 * Sorties (public/climat/eau-qui-manque/) :
 *   - donnees.json : séquences de niveaux (par ressource, mises en commun entre communes) et table des communes ;
 *   - france.json : contours 1000 m de toutes les communes ; dep/XX.json : contours 100 m et arrêtés du département.
 */
import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';

const [dossier, maj] = process.argv.slice(2);
if (!dossier || !/^\d{4}-\d\d-\d\d$/.test(maj ?? '')) {
  console.error('usage : tar -xOf historique-communes.zip | node scripts/eau-qui-manque.mjs <dossier> <AAAA-MM-JJ>');
  process.exit(1);
}
const SORTIE = 'public/climat/eau-qui-manque';
const JOUR = 86_400_000;
/** Jour 0 des séquences. Avant 2012, l'historique ne porte aucun niveau « alerte » ni plus : inexploitable. */
const ORIGINE = Date.UTC(2012, 0, 1);
const jourDe = (iso) => Math.round((Date.parse(`${iso}T00:00:00Z`) - ORIGINE) / JOUR);
const isoDe = (j) => new Date(ORIGINE + j * JOUR).toISOString().slice(0, 10);
const NIV = { vigilance: 1, alerte: 2, alerte_renforcee: 3, crise: 4 };
const RES = ['SUP', 'SOU', 'AEP'];
/** Métropole et Corse : départements 01 à 95, 2A, 2B (outre-mer 97x et 98x exclus). */
const METRO = (dep) => /^(\d\d|2[AB])$/.test(dep) && !dep.startsWith('9') || /^9[0-5]$/.test(dep);
const depDe = (code) => (code.startsWith('97') ? code.slice(0, 3) : code.slice(0, 2));

// ——— CSV minimal (guillemets doublés) ———
function* lignesCsv(texte, sep = ',') {
  let i = 0;
  const n = texte.length;
  while (i < n) {
    const ligne = [];
    let champ = '';
    let guill = false;
    for (; i < n; i++) {
      const c = texte[i];
      if (guill) {
        if (c === '"') {
          if (texte[i + 1] === '"') {
            champ += '"';
            i++;
          } else guill = false;
        } else champ += c;
      } else if (c === '"') guill = true;
      else if (c === sep) {
        ligne.push(champ);
        champ = '';
      } else if (c === '\n' || c === '\r') {
        if (c === '\r' && texte[i + 1] === '\n') i++;
        i++;
        break;
      } else champ += c;
    }
    ligne.push(champ);
    if (ligne.length > 1 || ligne[0]) yield ligne;
  }
}
function lireCsv(fichier) {
  const it = lignesCsv(fs.readFileSync(fichier, 'utf8').replace(/^﻿/, ''));
  const entete = it.next().value;
  return [...it].map((l) => Object.fromEntries(entete.map((k, i) => [k, l[i] ?? ''])));
}

// ——— Référentiel des communes (COG 2026) ———
const cog = lireCsv(path.join(dossier, 'v_commune_2026.csv')).filter((c) => c.TYPECOM === 'COM' && METRO(c.DEP));
const COMMUNES = new Map(cog.map((c) => [c.COM, { nom: c.LIBELLE, dep: c.DEP }]));
console.error(`COG 2026 : ${COMMUNES.size} communes en métropole`);
// Successeur actuel d'un code ancien (fusions, communes nouvelles, changements de département) en suivant les événements.
const suivants = new Map();
for (const m of lireCsv(path.join(dossier, 'v_mvt_commune_2026.csv'))) {
  if (m.TYPECOM_AP !== 'COM' || m.COM_AV === m.COM_AP) continue;
  if (!suivants.has(m.COM_AV)) suivants.set(m.COM_AV, new Set());
  suivants.get(m.COM_AV).add(m.COM_AP);
}
function actuel(code) {
  const vus = new Set();
  let c = code;
  while (!COMMUNES.has(c)) {
    if (vus.has(c)) return null;
    vus.add(c);
    const s = suivants.get(c);
    if (!s || s.size !== 1) return null; // scission : pas de successeur unique
    c = [...s][0];
  }
  return c;
}

// ——— Début de couverture par département : 1er janvier de l'année de son premier arrêté archivé ———
const premiers = {};
const arretesParDep = {};
const vusArretes = new Set();
for (const f of fs.readdirSync(dossier).filter((f) => /^arretes(-\d{4})?\.csv$/.test(f))) {
  for (const a of lireCsv(path.join(dossier, f))) {
    if (vusArretes.has(a.id) || !METRO(a.departement) || !/^\d{4}/.test(a.date_debut)) continue;
    vusArretes.add(a.id);
    const dep = a.departement;
    if (!premiers[dep] || a.date_debut < premiers[dep]) premiers[dep] = a.date_debut;
    let niveaux = [];
    try {
      niveaux = JSON.parse(a['zones_alerte.niveau_gravite'] || '[]');
    } catch {}
    const max = Math.max(0, ...niveaux.map((n) => NIV[n] ?? 0));
    (arretesParDep[dep] ??= []).push([a.date_debut, /^\d{4}/.test(a.date_fin) ? a.date_fin : null, max, a.numero, a.chemin_fichier && a.chemin_fichier !== 'null' ? a.chemin_fichier.replace('//arrete', '/arrete') : null]);
  }
}
const debutDep = Object.fromEntries(Object.entries(premiers).map(([d, iso]) => [d, Math.max(0, jourDe(`${iso.slice(0, 4)}-01-01`))]));

// ——— Lecture en flux de l'historique ———
const sequences = { SUP: new Map(), SOU: new Map(), AEP: new Map() }; // clé texte -> indice
const listes = { SUP: [], SOU: [], AEP: [] };
const intern = (r, runs) => {
  const cle = runs.join(',');
  let i = sequences[r].get(cle);
  if (i === undefined) {
    i = listes[r].length;
    sequences[r].set(cle, i);
    listes[r].push(runs);
  }
  return i;
};
const parCode = new Map(); // code VigiEau -> [iSUP, iSOU, iAEP]
let dernierJour = -1;
let premierAEP = Infinity;
let codeCourant = null;
let nbJours = 0;
// Construction des plages : [écart depuis la fin de la plage précédente, durée, niveau] à plat.
let etats = null;
const nouvelEtat = () => RES.map(() => ({ runs: [], fin: 0, debut: -1, niv: 0 }));
function clore(e, jour) {
  if (e.niv) {
    e.runs.push(e.debut - e.fin, jour - e.debut, e.niv);
    e.fin = jour;
  }
}
function finirCommune() {
  if (codeCourant === null) return;
  const j = dernierJour + 1;
  const ids = etats.map((e, k) => {
    clore(e, j);
    return intern(RES[k], e.runs);
  });
  parCode.set(codeCourant, ids);
}
const reJour = /\{"AEP":(null|"[a-z_]+"),"SOU":(null|"[a-z_]+"),"SUP":(null|"[a-z_]+"),"date":"(\d{4}-\d\d-\d\d)"\}/g;
const reCommune = /"commune":\{"code":"([^"]+)"/g;
let jourPrecedent = -1;
function traiter(texte, final) {
  const ev = [];
  let m;
  reCommune.lastIndex = 0;
  while ((m = reCommune.exec(texte))) ev.push(m);
  reJour.lastIndex = 0;
  while ((m = reJour.exec(texte))) ev.push(m);
  ev.sort((a, b) => a.index - b.index);
  const limite = final ? texte.length : texte.length - 400;
  let fin = 0;
  for (const x of ev) {
    if (x.index + x[0].length > limite) break;
    fin = x.index + x[0].length;
    if (x.length === 2) {
      finirCommune();
      codeCourant = x[1];
      etats = nouvelEtat();
      jourPrecedent = -1;
      continue;
    }
    const j = jourDe(x[4]);
    if (j < 0) continue;
    nbJours++;
    if (j !== jourPrecedent + 1 && jourPrecedent >= 0) {
      // Jour manquant dans la série : on clôt les plages (le trou reste sans niveau).
      etats.forEach((e) => clore(e, jourPrecedent + 1));
    }
    jourPrecedent = j;
    if (j > dernierJour) dernierJour = j;
    const niv = [x[3], x[2], x[1]].map((v) => (v === 'null' ? 0 : NIV[v.slice(1, -1)] ?? 0)); // SUP, SOU, AEP
    if (niv[2] && j < premierAEP) premierAEP = j;
    niv.forEach((n, k) => {
      const e = etats[k];
      if (n !== e.niv) {
        clore(e, j);
        e.niv = n;
        e.debut = j;
      }
    });
  }
  return texte.slice(fin);
}
process.stdin.setEncoding('utf8');
let reste = '';
let n = 0;
for await (const morceau of process.stdin) {
  reste = traiter(reste + morceau, false);
  if (++n % 4000 === 0) process.stderr.write(`\r${parCode.size} communes lues`);
}
traiter(reste, true);
finirCommune();
console.error(`\n${parCode.size} codes VigiEau, ${nbJours} jours-commune depuis 2012, dernier jour ${isoDe(dernierJour)}, eau potable dès ${isoDe(premierAEP)}`);
console.error(`séquences distinctes : SUP ${listes.SUP.length}, SOU ${listes.SOU.length}, AEP ${listes.AEP.length}`);

// ——— Rattachement au COG 2026 ———
const versActuel = new Map(); // code actuel -> codes VigiEau
let introuvables = [];
for (const code of parCode.keys()) {
  if (!METRO(depDe(code))) continue;
  const a = actuel(code);
  if (!a) {
    introuvables.push(code);
    continue;
  }
  if (!versActuel.has(a)) versActuel.set(a, []);
  versActuel.get(a).push(code);
}
// Fusion de plusieurs séquences : niveau maximal jour par jour (même règle que VigiEau entre zones d'une commune).
function deplier(runs) {
  const out = [];
  let fin = 0;
  for (let i = 0; i < runs.length; i += 3) {
    const debut = fin + runs[i];
    fin = debut + runs[i + 1];
    out.push([debut, fin, runs[i + 2]]);
  }
  return out;
}
function maxSequences(liste) {
  const bornes = new Set([0]);
  const plages = liste.flatMap(deplier);
  for (const [a, b] of plages) bornes.add(a).add(b);
  const pts = [...bornes].sort((a, b) => a - b);
  const runs = [];
  let fin = 0;
  let cour = null;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const niv = Math.max(0, ...plages.filter(([x, y]) => x <= a && y >= b).map((p) => p[2]));
    if (cour && cour.niv === niv && cour.fin === a) cour.fin = b;
    else {
      if (cour && cour.niv) {
        runs.push(cour.debut - fin, cour.fin - cour.debut, cour.niv);
        fin = cour.fin;
      }
      cour = { debut: a, fin: b, niv };
    }
  }
  if (cour && cour.niv) runs.push(cour.debut - fin, cour.fin - cour.debut, cour.niv);
  return runs;
}

const partageBrut = JSON.parse(fs.readFileSync(path.join(dossier, 'partage-communes.json'), 'utf8'));
const couverture = JSON.parse(fs.readFileSync(path.join(dossier, 'couverture-zones.json'), 'utf8'));
/** Seuil de signalement : la deuxième zone d'un même type couvre au moins 10 % de la commune. */
const PART_SECONDE = 0.1;
const partage = {};
for (const [code, p] of Object.entries(partageBrut)) {
  const garde = Object.fromEntries(Object.entries(p).filter(([, parts]) => parts.length >= 2 && parts[1] >= PART_SECONDE));
  if (Object.keys(garde).length) partage[code] = garde;
}
const population = JSON.parse(fs.readFileSync(path.join(dossier, 'population.json'), 'utf8'));
const popDe = new Map(population.map((c) => [c.code, c.population ?? null]));

// Contours : aire (km²) et géométries compactes.
const lireGeo = (f) => JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(dossier, f)))).features.filter((x) => METRO(x.properties.departement ?? depDe(x.properties.code)));
const MONDE_PX = 32768;
const versMonde = (lat, lon) => {
  const s = Math.sin((lat * Math.PI) / 180);
  return [((lon + 180) / 360) * MONDE_PX, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * MONDE_PX];
};
function aireKm2(geom) {
  // Aire sphérique approchée (formule de l'excès simplifiée, suffisante pour une pondération).
  const R = 6371.0088;
  const polys = geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates;
  let total = 0;
  for (const poly of polys)
    poly.forEach((anneau, k) => {
      let s = 0;
      for (let i = 0; i < anneau.length - 1; i++) {
        const [l1, p1] = anneau[i];
        const [l2, p2] = anneau[i + 1];
        s += ((l2 - l1) * Math.PI) / 180 * (2 + Math.sin((p1 * Math.PI) / 180) + Math.sin((p2 * Math.PI) / 180));
      }
      total += (k === 0 ? 1 : -1) * Math.abs((s * R * R) / 2);
    });
  return total;
}
/** Anneaux en coordonnées monde quantifiées (pas de 1/q pixel), premier point absolu puis écarts. */
function compacter(geom, q) {
  const polys = geom.type === 'Polygon' ? [geom.coordinates] : geom.coordinates;
  const anneaux = [];
  for (const poly of polys)
    for (const anneau of poly) {
      const out = [];
      let px = 0;
      let py = 0;
      for (const [lon, lat] of anneau.slice(0, -1)) {
        const [x, y] = versMonde(lat, lon);
        const ix = Math.round(x * q);
        const iy = Math.round(y * q);
        if (out.length && ix === px && iy === py) continue;
        out.push(ix - px, iy - py);
        px = ix;
        py = iy;
      }
      if (out.length >= 6) anneaux.push(out);
    }
  return anneaux;
}

const geo1000 = lireGeo('communes-1000m-2026.geojson.gz');
const geo100 = lireGeo('communes-100m-2026.geojson.gz');
const aires = new Map(geo100.map((f) => [f.properties.code, Math.round(aireKm2(f.geometry) * 100) / 100]));

// Table des communes : [nom, dep, iSUP, iSOU, iAEP, drapeaux, population, aire km², anciens codes]
// drapeaux : 1 = partagée entre zones SUP, 2 = partagée entre zones SOU, 4 = fusion (plusieurs codes VigiEau), 8 = absente de VigiEau,
// 16 / 32 = couverte en partie seulement par les zones SUP / SOU
const communes = {};
const stats = { absentes: 0, fusions: 0, partagees: 0 };
for (const [code, c] of [...COMMUNES].sort()) {
  const codes = versActuel.get(code) ?? [];
  let ids = null;
  let drap = 0;
  const direct = codes.includes(code);
  const sources = direct ? [code] : codes;
  if (sources.length === 1) ids = parCode.get(sources[0]);
  else if (sources.length > 1) {
    drap |= 4;
    stats.fusions++;
    ids = RES.map((r, k) => intern(r, maxSequences(sources.map((s) => listes[r][parCode.get(s)[k]]))));
  }
  if (!ids) {
    drap |= 8;
    stats.absentes++;
  }
  const p = partage[code];
  if (p?.SUP) drap |= 1;
  if (p?.SOU) drap |= 2;
  if (p) stats.partagees++;
  // Commune couverte en partie seulement par les zones d'alerte d'un type (entre 2 % et 98 % de sa surface).
  const cv = couverture[code];
  if (cv && cv.SUP > 0.02 && cv.SUP < 0.98) drap |= 16;
  if (cv && cv.SOU > 0.02 && cv.SOU < 0.98) drap |= 32;
  communes[code] = [c.nom, c.dep, ids ? ids[0] : -1, ids ? ids[1] : -1, ids ? ids[2] : -1, drap, popDe.get(code) ?? null, aires.get(code) ?? null, sources.length > 1 ? sources : 0];
}
console.error(`communes : ${Object.keys(communes).length} ; absentes de VigiEau ${stats.absentes} ; fusionnées ${stats.fusions} ; partagées entre zones ${stats.partagees} ; codes VigiEau sans successeur ${introuvables.length} (${introuvables.slice(0, 10).join(' ')})`);

fs.mkdirSync(path.join(SORTIE, 'dep'), { recursive: true });
const donnees = {
  source: 'VigiEau (ministère de la Transition écologique), « Donnée Sécheresse - VigiEau » : historique des restrictions par commune et arrêtés',
  url: 'https://www.data.gouv.fr/datasets/donnee-secheresse-vigieau',
  licence: 'Licence Ouverte Etalab 2.0',
  referentiel: 'Code officiel géographique 2026 (Insee) ; contours Etalab 2026 (IGN Admin Express) ; population geo.api.gouv.fr',
  miseAJour: maj,
  genere: new Date().toISOString().slice(0, 10),
  origine: isoDe(0),
  dernierJour: isoDe(dernierJour),
  debutEauPotable: isoDe(premierAEP),
  debutDepartements: debutDep,
  niveaux: ['vigilance', 'alerte', 'alerte_renforcee', 'crise'],
  sequences: listes,
  communes,
  /** Parts de la surface communale dans chaque zone d'alerte, pour les communes partagées (dernière version des zones). */
  partages: partage,
  /** Part de la surface communale couverte par des zones d'alerte, par type (communes partiellement couvertes seulement). */
  couvertures: Object.fromEntries(Object.entries(couverture).filter(([, c]) => (c.SUP > 0.02 && c.SUP < 0.98) || (c.SOU > 0.02 && c.SOU < 0.98))),
};
fs.writeFileSync(path.join(SORTIE, 'donnees.json'), JSON.stringify(donnees));
fs.writeFileSync(path.join(SORTIE, 'france.json'), JSON.stringify({ q: 10, communes: Object.fromEntries(geo1000.map((f) => [f.properties.code, compacter(f.geometry, 10)])) }));
const parDep = {};
for (const f of geo100) (parDep[f.properties.departement] ??= []).push(f);
for (const [dep, fs100] of Object.entries(parDep)) {
  const arr = (arretesParDep[dep] ?? []).sort((a, b) => a[0].localeCompare(b[0]));
  fs.writeFileSync(path.join(SORTIE, 'dep', `${dep}.json`), JSON.stringify({ q: 50, communes: Object.fromEntries(fs100.map((f) => [f.properties.code, compacter(f.geometry, 50)])), arretes: arr }));
}
for (const f of fs.readdirSync(SORTIE)) if (f.endsWith('.json')) console.error(f, `${(fs.statSync(path.join(SORTIE, f)).size / 1e6).toFixed(2)} Mo`);
