import assert from 'node:assert/strict';
import { bilanTempetes, casesTempetes, classesTempetes, couleurTempete, nomTempete, quandEnClair, stationTempete, sujetTempetes, texteTempetes, titreTempetes, type FichierTempetes } from '../src/lib/carte-meteo/tempetes';
import { villesDesReperes } from '../src/lib/carte-meteo/premier-40';
import { VILLES_REPERES } from '../src/lib/carte-meteo/villes-coords';

const f: FichierTempetes = {
  fin: '2026-12-24',
  stations: [
    ['66136001', 'PERPIGNAN', '66', 42.737, 2.873, 42, 1950, [['2009-01-24', 184], ['1958-04-04', 180], ['2026-02-12', 148]]],
    ['75114001', 'PARIS-MONTSOURIS', '75', 48.822, 2.338, 75, 1950, [['1999-12-26', 169]]],
    ['20314006', 'CAP CORSE', '20', 43.005, 9.36, 72, 1969, [['2018-01-16', 225]]],
    ['30339001', 'MONT AIGOUAL', '30', 44.121, 3.581, 1567, 1950, [['1982-11-08', 260]]],
  ],
};
const st = f.stations.map((s) => stationTempete(s, f.fin));
const villes = villesDesReperes(st, VILLES_REPERES, (a, b) => b.etes - a.etes);
const b = bilanTempetes(st, villes, f.fin)!;
const net = (s: string) => s.replace(/\s/g, ' ');
assert.equal(net(titreTempetes(b)), 'La plus forte rafale depuis 1950 Perpignan : 184 km/h en 2009');
assert.equal(net(quandEnClair('2009-01-24')), '24 janvier 2009, tempête Klaus');
assert.equal(nomTempete('1999-12-26'), 'Lothar');
assert.equal(nomTempete('1999-12-29'), null);
assert.equal(b.decembre1999, 25);
assert.equal(b.record.nom, 'Cap Corse');
const classes = classesTempetes(f);
assert.notEqual(couleurTempete(villes[0], 'tempete', classes), couleurTempete(st[3], 'tempete', classes));
assert.notEqual(couleurTempete(villes[0], 'vitesse', classes), couleurTempete(st[1], 'vitesse', classes));
assert.doesNotMatch(texteTempetes(b, 'en France', villes) + JSON.stringify(casesTempetes(b)), /undefined|NaN|null/);
const b66 = bilanTempetes(st.slice(0, 1), villes.slice(0, 1), f.fin)!;
assert.equal(net(casesTempetes(b66).annee[2].valeur), '180 km/h');
assert.equal(casesTempetes(b).annee[2].nom, 'Lothar et Martin, 1999');
assert.match(net(sujetTempetes('2026-12-26', b, 'en France')[0].titre), /Il y a 27 ans/);
assert.equal(sujetTempetes('2026-07-26', b, 'en France').length, 0);
assert.equal(sujetTempetes('2009-01-26', b, 'en France')[0].note, 90);
assert.equal(bilanTempetes([], [], f.fin), null);
console.log(net(texteTempetes(b, 'en France', villes)));
