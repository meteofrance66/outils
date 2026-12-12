/**
 * Contrôles de « L'eau qui manque » : comptage des jours (une seule fois par jour, ressources confondues), seuils, bornes de la
 * période, jours non documentés, et, si le fichier préparé existe, aucun cumul supérieur aux jours documentés.
 */
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {
  ABSENTE,
  calculerCommune,
  calculerTout,
  classeDe,
  classesAdaptees,
  CLASSES_FIXES,
  joursAuSeuil,
  jourDe,
  mediane,
  medianePonderee,
  niveauxJournaliers,
  plages,
  synthese,
  type DonneesEau,
} from '../src/lib/eau-qui-manque/restrictions';

// Plages à plat : écart, durée, niveau.
assert.deepEqual(plages([10, 5, 2, 3, 4, 4]), [
  [10, 15, 2],
  [18, 22, 4],
]);
const sup = plages([10, 10, 2]); // jours 10 à 19 : alerte
const sou = plages([15, 10, 3]); // jours 15 à 24 : alerte renforcée
// Chevauchement : chaque jour une seule fois.
assert.equal(joursAuSeuil([sup, sou], 0, 100, 2, 4), 15);
assert.equal(joursAuSeuil([sup, sou], 0, 100, 3, 4), 10);
assert.equal(joursAuSeuil([sup, sou], 0, 100, 4, 4), 0);
assert.equal(joursAuSeuil([sup], 0, 100, 1, 4), 10);
// Bornes : [a, b[.
assert.equal(joursAuSeuil([sup, sou], 12, 16, 2, 4), 4);
assert.equal(joursAuSeuil([sup, sou], 20, 20, 2, 4), 0);
// Niveau maximal du jour : 15-19 est en alerte renforcée (pas compté deux fois en « alerte » seule).
assert.equal(joursAuSeuil([sup, sou], 0, 100, 2, 2), 5);
const n = niveauxJournaliers([sup, sou], 8, 26);
assert.deepEqual([...n], [0, 0, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 0]);

// Données synthétiques : deux départements, l'un couvert depuis 2017.
const d: DonneesEau = {
  source: '',
  url: '',
  licence: '',
  referentiel: '',
  miseAJour: '2026-12-12',
  genere: '2026-12-12',
  origine: '2012-01-01',
  dernierJour: '2026-12-12',
  debutEauPotable: '2024-04-28',
  debutDepartements: { '01': 0, '02': jourDe('2017-01-01') },
  niveaux: [],
  sequences: { SUP: [[jourDe('2016-07-01'), 100, 2]], SOU: [[]], AEP: [[jourDe('2024-07-01'), 30, 4]] },
  communes: {
    '01001': ['A', '01', 0, 0, 0, 0, 100, 10, 0],
    '02001': ['B', '02', 0, 0, 0, 0, 300, 5, 0],
    '03001': ['C', '03', -1, -1, -1, ABSENTE, 50, 1, 0],
  },
  partages: {},
  couvertures: {},
};
const r = { a: jourDe('2012-01-01'), b: jourDe('2026-12-13'), seuil: 'alerte' as const, ressources: ['SUP', 'SOU', 'AEP'] as ('SUP' | 'SOU' | 'AEP')[] };
const a = calculerCommune(d, '01001', r);
assert.equal(a.jours, 130);
assert.deepEqual(a.ressourcesManquantes, ['AEP']);
// Département couvert depuis 2017 : les 2016 ne sont pas documentés, donc ni comptés ni pris pour zéro.
const b = calculerCommune(d, '02001', r);
assert.equal(b.jours, 30);
assert.equal(b.documentes, jourDe('2026-12-13') - jourDe('2017-01-01'));
const c = calculerCommune(d, '03001', r);
assert.equal(c.jours, null);
// Eau potable seule avant son entrée dans VigiEau : non documentée.
assert.equal(calculerCommune(d, '01001', { ...r, ressources: ['AEP'], b: jourDe('2024-01-01') }).jours, null);
const tous = calculerTout(d, ['01001', '02001', '03001'], r);
const s = synthese(d, tous);
assert.equal(s.documentees, 2);
assert.equal(s.absentes, 1);
assert.equal(s.depassements, 0);
assert.equal(s.concernees, 2);
assert.equal(mediane([1, 3, 2]), 2);
assert.equal(mediane([1, 2, 3, 4]), 2.5);
assert.equal(medianePonderee([{ x: 130, w: 100 }, { x: 30, w: 300 }]), 30);
assert.equal(classeDe(0, CLASSES_FIXES), 0);
assert.equal(classeDe(249, CLASSES_FIXES), 1);
assert.equal(classeDe(1500, CLASSES_FIXES), 6);
const ad = classesAdaptees(365);
assert.ok(ad.every((x, i) => i === 0 || x > ad[i - 1]), `classes adaptées croissantes : ${ad}`);

// Fichier réel.
const f = 'public/climat/eau-qui-manque/donnees.json';
if (fs.existsSync(f)) {
  const reel = JSON.parse(fs.readFileSync(f, 'utf8')) as DonneesEau;
  const codes = Object.keys(reel.communes);
  for (const [seuil, ressources] of [
    ['alerte', ['SUP', 'SOU', 'AEP']],
    ['vigilance', ['SUP']],
    ['crise', ['AEP']],
  ] as const) {
    const reg = { a: jourDe('2017-01-01'), b: jourDe(reel.dernierJour) + 1, seuil, ressources: [...ressources] };
    const res = calculerTout(reel, codes, reg);
    const sy = synthese(reel, res);
    assert.equal(sy.depassements, 0, 'un cumul dépasse les jours documentés');
    for (const x of res) if (x.jours !== null) assert.ok(x.jours >= 0 && x.jours <= x.periode, `${x.code} : ${x.jours} jours sur ${x.periode}`);
    // Calcul mis en commun identique au calcul commune par commune (échantillon).
    for (const code of codes.filter((_, i) => i % 997 === 0)) assert.deepEqual(res[codes.indexOf(code)].jours, calculerCommune(reel, code, reg).jours);
    console.log(`${seuil} [${ressources.join('+')}] 2017-${reel.dernierJour} : ${sy.documentees} communes documentées / ${sy.communes}, médiane ${sy.medianeCommunes} j, concernées ${(sy.partCommunes * 100).toFixed(1)} %, max ${sy.max?.jours} j (${sy.max?.code})`);
  }
}
console.log('eau-qui-manque : OK');
