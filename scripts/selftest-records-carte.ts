// « Maxi du jour », option « Seulement les records » : tri, nombre, titre ; capteurs en panne écartés. npx tsx scripts/selftest-records-carte.ts
import assert from 'node:assert/strict';
import { ancienRecord, propositionsRecords, recordsAMontrer, trierRecords } from '../src/lib/carte-meteo/records-carte';
import type { RecordPresse } from '../src/lib/carte-meteo/studio-presse';
import { mesuresAberrantes } from '../src/lib/carte-meteo/valeurs-aberrantes';
import { jourDepuis, sansStations, stationsEnPanne } from '../src/lib/records-temperature/conversion';

const sp = (s: string) => s.replace(/[\u00a0\u202f]/g, ' ');
const r = (nom: string, valeur: number, avant: number, x: Partial<RecordPresse> = {}): RecordPresse => ({ nom, dep: '66', lat: 42.6, lon: 2.4, famille: 'heat', portee: 'daily', valeur, avant, le: '1994-12-11', ...x });
const l = [r('Canet', 26.3, 26.2), r('Collioure', 20, 15), r('Eus', 24.8, 24.5, { portee: 'monthly' }), r('Le Vigan', 22.4, 21.1, { portee: 'monthly', dep: '30' }), r('Arques', -9, -8, { famille: 'cold', portee: 'absolute' })];
const tous = trierRecords(l, 'tous');
assert.deepEqual(tous.map((x) => x.nom), ['Le Vigan', 'Eus', 'Collioure', 'Canet'], 'mois avant le jour, puis la marge ; pas de froid');
assert.deepEqual(trierRecords(l, 'mois').map((x) => x.nom), ['Le Vigan', 'Eus']);
assert.deepEqual(recordsAMontrer(tous).map((x) => x.nom), ['Canet', 'Le Vigan', 'Eus', 'Collioure'], 'la valeur du titre passe en premier');
assert.deepEqual(recordsAMontrer([]), []);
assert.equal(sp(ancienRecord(l[2])), 'avant : 24,5°C en 1994');
const t = (x: RecordPresse[], montres = x.length, lieu = 'en France', dep = true) => propositionsRecords(x, '2026-12-25', montres, lieu, dep, true).observees;
assert.equal(sp(t(tous, 2).titre), '4 records de douceur pour un 25 décembre\nDont [2] records pour tout le mois de décembre\nValeur la plus haute : [26,3°C] à Canet (Pyrénées-Orientales)');
assert.equal(sp(t(tous, 2).sous), 'Sur la carte : 2 des 4 records, valeurs provisoires');
assert.equal(sp(t(trierRecords(l, 'mois')).titre).split('\n')[0], '2 records de douceur pour un mois de décembre');
assert.equal(sp(t([l[0]], 1, 'dans les Pyrénées-Orientales', false).titre), '1 record de douceur pour un 25 décembre dans les Pyrénées-Orientales\nTempérature mesurée : [26,3°C] à Canet');
assert.equal(sp(t([]).titre), 'Aucun record de douceur battu en France');
// Mini : records de froid seulement, la valeur la plus basse en premier et dans le titre.
const f = trierRecords([...l, r('Mouthe', -21, -20.5, { famille: 'cold', dep: '25' }), r('Nîmes', 22, 21, { famille: 'tropical' }), r('Dax', -7, -3, { famille: 'cold' })], 'tous', 'cold');
assert.deepEqual(f.map((x) => x.nom), ['Arques', 'Dax', 'Mouthe'], 'absolu, puis la marge ; ni chaleur ni nuit chaude');
assert.deepEqual(recordsAMontrer(f).map((x) => x.nom), ['Mouthe', 'Arques', 'Dax']);
const froid = (x: RecordPresse[]) => sp(propositionsRecords(x, '2026-12-25', x.length, 'en France', true, true, 'cold').observees.titre);
assert.equal(froid(f), '3 records de froid pour un 25 décembre\nDont [1] record absolu\nValeur la plus basse : [−21,0°C] à Mouthe (Doubs)');
assert.equal(froid([]), 'Aucun record de froid battu en France');
assert.match(sp(t([r('A', 41, 30, { portee: 'absolute' }), r('B', 40, 30, { portee: 'absolute' })]).titre), /^2 records de douceur absolus/);
for (const x of [t(tous, 2), t([]), t([l[0]])]) assert.ok(!/undefined|NaN|[Dd]emain/.test(x.titre + x.sous));

// Capteur en panne : −36,9°C contre −13,4°C ; toutes les valeurs de la station sont écartées, même les plausibles, et elles seules.
const ev = (id: string, valeur: number, absolu: number, ouverture: number | null = 1993, flags = ['absolute']) => ({ id, name: id, lat: 45, lon: 0.8, altitude: 200, value: valeur, flags, opening_year: ouverture, records: { absolute: { value: absolu, date: '2012-02-11' }, daily: { value: absolu, date: '2012-12-25' } } });
const jour = (date: string, events: object) => jourDepuis({ date, events, provisional: true })!;
const auj = jour('2026-12-25', { cold: [ev('16363001', -36.9, -13.4), ev('66', -14, -13.4), ev('77', -3, 6.9, 2026)] });
const hier = jour('2026-12-23', { heat: [ev('16363001', 17.7, 41, 1993, ['daily']), ev('66', 18, 17)] });
const panne = stationsEnPanne([auj, hier, null]);
assert.deepEqual([...panne], ['16363001'], 'un vrai record et une station toute neuve restent');
assert.deepEqual(sansStations(hier, panne).evenements.map((e) => e.id), ['66']);
assert.deepEqual(sansStations(auj, panne).evenements.map((e) => e.id), ['66', '77']);
// Valeur très loin des stations voisines : écartée à 10°C, un vrai record à 7°C reste.
const voisines = Array.from({ length: 8 }, (_, i) => ({ lat: 45 + i * 0.05, lon: 0.8, alt: 200, v: 10 }));
assert.deepEqual([...mesuresAberrantes([{ lat: 45.1, lon: 0.9, alt: 200, v: 21 }, { lat: 45.2, lon: 0.9, alt: 200, v: 17 }, ...voisines], 10).keys()], [0]);
console.log('Records sur la carte : tout est bon');
