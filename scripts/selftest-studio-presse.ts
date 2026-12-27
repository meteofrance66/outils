import assert from 'node:assert/strict';
import { THEMES_DES_CARTES, THEMES_PRESSE, themesDuSujet } from '../src/lib/carte-meteo/themes-presse';
import { chiffresDuJour, ecartNormale, histoireDuJour, sujetsAVenir, sujetsPresse, type DonneesPresse, type RecordPresse, type StationPresse } from '../src/lib/carte-meteo/studio-presse';

const st = (nom: string, x: Partial<StationPresse> = {}): StationPresse => ({ nom, dep: '66', lat: 42.7, lon: 2.9, alt: 40, ...x });
const rec = (x: Partial<RecordPresse>): RecordPresse => ({ nom: 'PERPIGNAN', dep: '66', lat: 42.7, lon: 2.9, famille: 'heat', portee: 'daily', valeur: 22.4, avant: 21.9, le: '1997-12-24', ...x });
/** Texte à espaces simples (la typographie française met des espaces insécables). */
const simple = (t: string) => t.replace(/\s/g, ' ');
const base: DonneesPresse = { jusqua: '2026-12-24T07:00:00Z', jour: '2026-12-24', hier: '2026-12-23', finPluie: '2026-12-22', stations: [], records: [], menaces: [], marees: [] };
const sujets = (s: StationPresse[], records: DonneesPresse['records'] = []) => sujetsPresse(base, s, records, 'en France', true);
const stations = [
  st('PERPIGNAN', { t: 12, tn: 6, txh: 18, tnh: 8, ntx: 12, ntn: 4, rafh: 121, rrh: 0, solh: 8.2, r30: 5, rjx: [24, 'en 1997'], rjn: [-6, 'en 1962'] }),
  st('CAIXAS', { t: 4, tn: -3.2, txh: 15, tnh: 5, ntx: 10, ntn: 2, rafh: 60, rrh: 42.5, solh: 7, r30: 120, rjx: [21, 'en 2001'], rjn: [-9, 'en 1970'] }),
  st('PRADES', { t: -1, tn: -4, txh: 16, tnh: 6, ntx: 11, ntn: 3, rafh: 80, rrh: 21, solh: 6, r30: 60 }),
  st('SOMMET', { alt: 2400, t: -14, tn: -18, txh: 30, tnh: -20, rafh: 90 }),
];
// Normale : (18+8-12-4)/2 = 5, (15+5-10-2)/2 = 4, (16+6-11-3)/2 = 4 ; la montagne et les stations sans normale ne comptent pas.
assert.deepEqual(ecartNormale(stations), { ecart: 4.3, n: 3 });
assert.equal(ecartNormale(stations.slice(0, 2)), null);

const s = sujets(stations);
assert.deepEqual(s.map((x) => x.note), [...s.map((x) => x.note)].sort((a, b) => b - a));
const par = (id: string) => s.find((x) => x.id === id);
assert.match(simple(par('vent-rafh')!.titre), /121 km\/h à Perpignan \(Pyrénées-Orientales\), mercredi 23 décembre/);
assert.match(simple(par('pluie-rrh')!.titre), /42,5 mm à Caixas/);
assert.match(simple(par('gel')!.titre), /−4,0/); // le sommet, à 2400 m, est écarté comme sur l'affiche
assert.match(simple(par('gel')!.texte), /2 stations sur 3/);
assert.match(simple(par('normale')!.titre), /4,3°C au-dessus/);
assert.equal(par('vent-raf'), undefined);
assert.equal(new Set(s.map((x) => x.id)).size, s.length);
assert.match(simple(par('pluie-30j')!.texte), /jusqu’au 22 décembre/);
// Zone vide : aucun sujet, aucun chiffre, pas d'erreur.
assert.deepEqual(sujets([]), []);
assert.deepEqual(chiffresDuJour(base, [], true).hier, []);
assert.equal(histoireDuJour([], true), null);

// Records : la portée la plus forte d'abord, un record absolu passe devant tout le reste.
const r = sujets(stations, [{ date: '2026-12-24', records: [rec({}), rec({ nom: 'CERET', portee: 'absolute', valeur: 30, avant: 28 }), rec({ famille: 'cold', valeur: -9, avant: -8 })] }]);
assert.match(simple(r[0].titre), /^Un record de douceur absolu/);
assert.match(simple(r[0].texte), /30,0°C à Céret.*contre 28,0°C en 1997.*1 record de douceur de moindre portée/);
assert.ok(r.some((x) => x.rubrique === 'Records battus' && /froid pour un 24 décembre/.test(simple(x.titre))));
const c = chiffresDuJour({ ...base, records: [{ date: '2026-12-24', records: [rec({})] }] }, stations, true);
assert.equal(c.aujourdhui.find((x) => x.id === 'records')!.valeur, '1');
assert.match(simple(c.hier.find((x) => x.id === 'rafh')!.valeur), /^121/);

const v = sujetsAVenir([{ date: '2026-12-26', records: [rec({}), rec({ nom: 'PRADES' })] }], [{ pic: '2027-01-25', coef: 104 }], true);
assert.match(simple(v[0].titre), /^Samedi 26 décembre : 2 records de douceur possibles pour la date/);
assert.match(simple(v[1].titre), /lundi 25 janvier : coefficient 104/);
// Jamais « demain » : le jour de la semaine est écrit.
assert.ok(![...s, ...r, ...v].some((x) => /demain/i.test(x.titre + x.texte)));
const h = histoireDuJour(stations, false)!;
assert.match(simple(h.haut), /24,0°C à Perpignan, en 1997/);
assert.match(simple(h.bas), /−9,0°C à Caixas, en 1970/);
// Thèmes : chaque sujet en a un, et chaque thème mène à une carte (la mer n'a que ses grandes marées).
assert.ok([...s, ...r, ...v].every((x) => themesDuSujet(x).length > 0));
assert.ok(THEMES_PRESSE.every(([t]) => t === 'mer' || Object.values(THEMES_DES_CARTES).some((l) => l.includes(t))));
assert.deepEqual(themesDuSujet({ id: 'records-battus-cold-2026-12-26' }), ['records', 'temperatures', 'froid']);
console.log('ok');
