/**
 * Contrôles de l'outil DICRIM : classement des valeurs brutes, catégories exclusives et ordre de priorité, dénominateur des
 * pourcentages, et, sur le fichier préparé : chaque commune une seule fois, catégories qui totalisent le périmètre.
 */
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {
  CATEGORIES,
  DEP_SANS_RISQUE,
  FAMILLES_DEFAUT,
  classerCommune,
  classerTout,
  classerValeur,
  familleDe,
  synthese,
  type DonneesDicrim,
  type LigneDicrim,
} from '../src/lib/dicrim/dicrim';

// Valeurs brutes
assert.deepEqual(classerValeur('2013-01-01 01:00:00', 2026), { type: 'date', annee: 2013 });
assert.deepEqual(classerValeur('2026-12-31 01:00:00', 2026), { type: 'date', annee: 2026 }, 'année seule exploitable : 31 décembre de l’année d’extraction accepté');
assert.deepEqual(classerValeur('2027-01-01 01:00:00', 2026), { type: 'invalide', annee: null });
assert.deepEqual(classerValeur('1900-01-01 00:09:21', 2026), { type: 'defaut', annee: null });
assert.deepEqual(classerValeur('', 2026), { type: 'vide', annee: null });
assert.deepEqual(classerValeur('  ', 2026), { type: 'vide', annee: null });
assert.deepEqual(classerValeur('01/02/2010', 2026), { type: 'invalide', annee: null });
assert.deepEqual(classerValeur('1975-01-01', 2026), { type: 'invalide', annee: null });

// Familles
assert.equal(familleDe(112), 11);
assert.equal(familleDe(13), 13);
assert.equal(familleDe(172), 17);
assert.equal(familleDe(31), 3);
assert.equal(familleDe(321), 3);
assert.equal(familleDe(0), 0);

// Catégories et priorité
const nat = new Set(FAMILLES_DEFAUT);
const l = (valeurs: string | null, risques: string, drap = 0): LigneDicrim => ['X', '01', valeurs, risques, drap, 0];
assert.equal(classerCommune('1', l('2010-01-01 01:00:00', '11.112'), nat, 2026).categorie, 'date');
assert.equal(classerCommune('1', l('2010-01-01 01:00:00 | 1900-01-01 00:09:21', '13'), nat, 2026).annee, 2010);
assert.equal(classerCommune('1', l('2010-12-31 01:00:00 | 2018-01-01 01:00:00', '13'), nat, 2026).annee, 2018, 'année la plus récente');
assert.equal(classerCommune('1', l('1900-01-01 00:09:21', '12'), nat, 2026).categorie, 'a_verifier');
assert.equal(classerCommune('1', l('', '12'), nat, 2026).categorie, 'a_verifier');
assert.equal(classerCommune('1', l(null, '16'), nat, 2026).categorie, 'absente');
assert.equal(classerCommune('1', l(null, '24'), nat, 2026).categorie, 'sans_risque', 'risque technologique seul : hors périmètre par défaut');
assert.equal(classerCommune('1', l('2010-01-01 01:00:00', '24'), nat, 2026).categorie, 'sans_risque', 'un DICRIM daté ne fait pas entrer la commune dans le périmètre');
assert.equal(classerCommune('1', l(null, '24'), new Set([24]), 2026).categorie, 'absente');
assert.equal(classerCommune('1', l(null, '18'), nat, 2026).categorie, 'sans_risque', 'radon non retenu par défaut');
assert.equal(classerCommune('1', l('2010-01-01 01:00:00', '11', DEP_SANS_RISQUE), nat, 2026).categorie, 'indisponible', 'département sans données : prioritaire');
assert.equal(classerCommune('1', l(null, ''), nat, 2026).categorie, 'sans_risque');

// Synthèse : dénominateur = périmètre
const s = synthese([
  classerCommune('a', l('2010-01-01', '11'), nat, 2026),
  classerCommune('b', l('', '11'), nat, 2026),
  classerCommune('c', l(null, '11'), nat, 2026),
  classerCommune('d', l(null, '11'), nat, 2026),
  classerCommune('e', l('2012-01-01', '24'), nat, 2026),
  classerCommune('f', l(null, '11', DEP_SANS_RISQUE), nat, 2026),
]);
assert.equal(s.communes, 6);
assert.equal(s.perimetre, 4);
assert.equal(s.part('absente'), 0.5);
assert.equal(s.part('date'), 0.25);
assert.equal(s.part('sans_risque'), 0, 'hors périmètre : pas de pourcentage');
assert.equal(s.horsPerimetreAvecDate, 1);
assert.ok(s.totalOk);
assert.equal(s.doublons, 0);

// Fichier préparé
const chemin = 'public/climat/dicrim/donnees.json';
if (fs.existsSync(chemin)) {
  const d = JSON.parse(fs.readFileSync(chemin, 'utf8')) as DonneesDicrim;
  const codes = Object.keys(d.communes);
  assert.equal(new Set(codes).size, codes.length, 'chaque commune une seule fois');
  for (const [code, x] of Object.entries(d.communes)) {
    assert.match(code, /^(\d{5}|2[AB]\d{3})$/, `code INSEE ${code}`);
    assert.equal(x.length, 6);
  }
  // Les valeurs brutes de la table se retrouvent toutes dans les effectifs du fichier source (métropole + hors métropole).
  const brutes = Object.values(d.communes).reduce((n, x) => n + (x[2] === null ? 0 : x[2].split(' | ').length), 0);
  assert.ok(brutes <= d.controle.dicrim.lignes, 'pas plus de valeurs que de lignes DICRIM');
  for (const familles of [FAMILLES_DEFAUT, [...FAMILLES_DEFAUT, 18], [11], [21, 22, 23, 24, 25]]) {
    const r = classerTout(d, codes, familles);
    const sy = synthese(r);
    assert.ok(sy.totalOk, 'catégories exclusives qui totalisent les communes');
    assert.equal(sy.doublons, 0);
    assert.equal(sy.perimetre + sy.parCategorie.sans_risque + sy.parCategorie.indisponible, sy.communes);
    const somme = CATEGORIES.filter((c) => c.perimetre).reduce((t, c) => t + sy.part(c.id), 0);
    assert.ok(Math.abs(somme - 1) < 1e-9, 'parts du périmètre = 100 %');
    console.log(
      `familles ${familles.join(',')} : ${sy.communes} communes ; périmètre ${sy.perimetre} ; ${CATEGORIES.map((c) => `${c.court} ${sy.parCategorie[c.id]}`).join(', ')} ; hors périmètre avec année ${sy.horsPerimetreAvecDate}`,
    );
  }
}
console.log('dicrim : OK');
