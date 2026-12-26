import assert from 'node:assert/strict';
import { calculer66 } from '../src/lib/carte-meteo/le66-serveur';
import { classement, fiche66, lieu66, vent66, type Journee66, type Station66 } from '../src/lib/carte-meteo/le66';
import type { HourlyObs, ObsSnapshot } from '../src/lib/obs/types';

const st = (nom: string, x: Partial<Station66>): Station66 => ({ id: nom, ...lieu66(nom), alt: 300, tx: null, txH: null, tn: null, tnH: null, raf: null, rafH: null, rr: null, var24: null, t: null, ...x });
const jour = (stations: Station66[], x: Partial<Journee66> = {}): Journee66 => ({ jour: '2026-12-25', quand: 'hier', jusqua: '2026-12-25T23:00:00.000Z', complete: true, stations, contraste: null, direction: 310, heureVar: null, ...x });
const o = { n: 5, ecart: 'maxi' as const };

// Classement : ex æquo au même rang, mesure absente jamais comptée comme zéro.
const S = [st('EUS', { tx: 24.8, tn: 3.7, rr: 0 }), st('CERET', { tx: 23.1, tn: 5.8, rr: 0 }), st('VINCA', { tx: 23.1, tn: 3.8 }), st('CAIXAS', { tx: 22, tn: 11.3, raf: 79 }), st('PUIGMAL-NIVOSE', { tx: 7.1, tn: -3.6 })];
assert.deepEqual(classement(S, 'tx').map((x) => x.rang), [1, 2, 2, 4, 5]);
assert.equal(classement(S, 'raf').length, 1);
assert.equal(classement(S, 'tn')[0].s.nom, 'Puigmal');
assert.equal(classement(S, 'amplitude')[0].v, 21.1);
// Titres : la commune d'abord ; articles et fêtes.
const f = (sujet: Parameters<typeof fiche66>[1], j = jour(S)) => fiche66(j, sujet, o)!;
assert.equal(f('chaud').titre, 'Eus écrase tout le monde : 24,8°C à Noël !');
assert.equal(f('froid').titre, 'Le Puigmal grelotte : −3,6°C à Noël !');
assert.equal(f('vent').titre, 'La tramontane souffle fort à Caixas : 79 km/h');
assert.equal(f('vent', jour([st('PUIGMAL-NIVOSE', { raf: 130 })])).titre, 'La tramontane se déchaîne au Puigmal : 130 km/h');
assert.match(f('vent', jour(S, { direction: null })).titre, /^Le vent /);
assert.equal(f('pluie').titre, 'Pas une goutte dans le 66 !');
assert.equal(fiche66(jour([st('EUS', { tx: 20 })]), 'pluie', o), null, 'sans pluviomètre, on ne dit pas que c’est sec');
assert.equal(f('ecart').ecart!.v, 17.7);
assert.equal(f('chaud', jour([st('EUS', { tx: 20 }), st('CERET', { tx: 20 })])).titre, 'Céret et Eus à égalité : 20°C à Noël !');
assert.equal(fiche66(jour(S), 'reveil', o), null, 'le réveil ne vaut que pour la journée en cours');
for (const s of ['extremes', 'chaud', 'vent'] as const) assert.ok(!/\*|demain/i.test(f(s).texte + f(s).texteCa));
assert.ok(f('chaud', jour(S, { complete: false })).texte.includes('provisoires'));
assert.deepEqual([310, 0, 120, 230, null].map(vent66), ['tramontane', 'tramontane', 'marinade', 'vent', 'vent']);

// Calcul : une station à qui il manque des heures n'est pas classée, une valeur impossible est ignorée.
const H = 3600_000;
const debut = Date.parse('2026-12-24T23:00:00Z');
const serie = (n: number, t: (i: number) => number): HourlyObs[] => Array.from({ length: n }, (_, i) => ({ time: new Date(debut + (i + 1) * H).toISOString(), t: t(i), tx: t(i) + 0.5, tn: t(i) - 0.5, rr1: i === 3 ? 1.2 : 0, ff: 40, dd: 315 }));
const poste = (id: string, name: string) => ({ id, name, dept: '66', lat: 42.6, lon: 2.4, alt: 300, kind: 'principale' as const });
const snap: ObsSnapshot = {
  updatedAt: '2026-12-26T06:00:00Z', source: 'essai', errors: [], stations: [poste('a', 'EUS'), poste('b', 'CERET'), poste('c', 'VINCA')],
  obs: { a: [...serie(26, (i) => (i < 14 ? i : 28 - i))], b: serie(26, () => 5), c: serie(10, () => -9) },
  rafH: { a: Object.fromEntries(serie(26, () => 0).map((x, i) => [x.time, i === 9 ? 91.4 : 30])) },
};
const r = calculer66(snap, {}, 'hier')!;
assert.equal(r.jour, '2026-12-25');
assert.equal(r.complete, true);
assert.deepEqual(r.stations.map((s) => s.nom), ['Eus', 'Céret'], 'Vinça, dix heures seulement, est laissée de côté');
const eus = r.stations[0];
assert.deepEqual([eus.tx, eus.tn, eus.raf, eus.rr], [14.5, -0.5, 91, 1.2]);
assert.equal(r.stations[1].raf, null);
assert.equal(r.contraste!.v, 9);
assert.equal(r.direction, 315);
console.log('le66 : ok');
