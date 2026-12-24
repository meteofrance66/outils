// Verglas : les heures à risque (Actu, Studio Presse) : niveau heure par heure, plages, nuits, textes, palette, sujet. npx tsx --conditions=react-server scripts/selftest-verglas.ts
import assert from 'node:assert/strict';
import { hauteurSoleil, heuresVerglas, niveauxVerglas, nuitEnClair, pastilleVerglas, plageVerglas, propositionsVerglas, sujetVerglas, type HeurePrevue, type NuitVerglas } from '../src/lib/carte-meteo/verglas';
import { pointsDepartement, reponseVerglas, soirParDefaut, soirsCouverts, type PointVerglas } from '../src/lib/carte-meteo/verglas-serveur';
import { PALETTE_VERGLAS } from '../src/lib/carte-meteo/palettes-affiche';
import { verifierDonnees, verifierTextes } from '../src/lib/carte-meteo/affiche-controle';
import { calculerChamp, garderSommets } from '../src/lib/carte-meteo/degrade-temperature';
import type { ReleveTemperature } from '../src/lib/carte-meteo/obs-temperature';

const H = 3_600_000;
const t0 = Date.parse('2026-12-24T17:00:00Z');
const nuit = (f: (i: number) => Partial<HeurePrevue>, n = 14) =>
  niveauxVerglas(Array.from({ length: n }, (_, i) => ({ t: t0 + i * H, temp: 5, rosee: 1, humidite: 80, pluie: 0, neige: 0, nuagesBas: 100, nuagesHauts: 0, vent: 10, visibilite: 20, ...f(i) })), 45, 3);

// Soleil : haut à midi en juin, couché une nuit de décembre.
assert.ok(Math.abs(hauteurSoleil(Date.parse('2026-06-21T12:00:00Z'), 45, 0) - 68.4) < 0.6);
assert.ok(hauteurSoleil(Date.parse('2026-12-24T23:00:00Z'), 45, 3) < -50);

// Pluie par temps doux, froid sec : aucun risque.
assert.ok(nuit(() => ({ pluie: 2 })).every((n) => n === 0));
assert.ok(nuit(() => ({ temp: -6, rosee: -14, humidite: 45, nuagesBas: 0 })).every((n) => n === 0));
// Pluie sur un sol gelé : fort, puis sévère quand elle dure.
const verglacante = nuit((i) => ({ temp: -2, rosee: -2, humidite: 98, pluie: i >= 4 && i < 8 ? 0.5 : 0 }));
assert.equal(verglacante[4], 3);
assert.equal(verglacante[7], 4);
// Neige par grand froid : ce n'est pas du verglas.
assert.ok(Math.max(...nuit((i) => ({ temp: -4, rosee: -6, humidite: 80, pluie: i === 3 ? 1 : 0, neige: i === 3 ? 1 : 0 }))) <= 1);
// Averse puis éclaircie et gel : la chaussée mouillée regèle ; sèche, non.
const regel = nuit((i) => ({ temp: 4 - i * 0.7, rosee: 3 - i * 0.7, humidite: 92, pluie: i < 2 ? 2 : 0, nuagesBas: i < 2 ? 100 : 0, vent: 5 }));
assert.equal(regel[1], 0);
assert.ok(Math.max(...regel) >= 2 && regel.indexOf(Math.max(...regel)) >= 4, regel.join(''));
// Brouillard givrant ; givre par air humide ; heure sans prévision.
assert.ok(nuit(() => ({ temp: -2, rosee: -2, humidite: 100, visibilite: 0.2 })).slice(1).every((n) => n === 2));
assert.ok(nuit(() => ({ temp: -1, rosee: -1.5, humidite: 96, nuagesBas: 0, vent: 4 })).slice(2).includes(1));
assert.equal(nuit((i) => (i === 2 ? { temp: null } : {}))[2], -1);

// Heures à risque : autour du niveau le plus fort, une heure d'accalmie ne coupe pas, deux si.
assert.deepEqual(plageVerglas([0, 1, 1, 0, 0, 0, 2, 0, 3, 1, 0, 0]), { niveau: 3, debut: 6, fin: 10 });
assert.deepEqual(plageVerglas([1, 1, 1, 0, 0, 0], 2), { niveau: 1, debut: 2, fin: 3 });
assert.equal(plageVerglas([0, 0, -1]).niveau, 0);
assert.equal(heuresVerglas({ niveau: 2, debut: 10, fin: 15 }), '4h à 9h');
assert.equal(heuresVerglas({ niveau: 2, debut: 4, fin: 6 }), '22h à minuit');
assert.equal(heuresVerglas({ niveau: 2, debut: 6, fin: 18 }), 'minuit à midi');
assert.equal(heuresVerglas({ niveau: 0, debut: 0, fin: 0 }), '');

// Nuits : seulement celles que le modèle couvre jusqu'à midi ; avant 10 h, la nuit en cours.
assert.deepEqual(soirsCouverts(Date.parse('2026-12-24T06:00:00Z'), Date.parse('2026-12-26T00:00:00Z')), ['2026-12-23', '2026-12-24']);
assert.equal(soirParDefaut(Date.parse('2026-12-24T06:00:00Z')), '2026-12-23');
assert.equal(soirParDefaut(Date.parse('2026-12-24T09:30:00Z')), '2026-12-24');
assert.equal(nuitEnClair('2026-12-24'), 'Nuit du jeudi 24 au vendredi 25 décembre');
assert.equal(nuitEnClair('2026-12-31'), 'Nuit du jeudi 31 décembre au vendredi 1er janvier');

// Fichier départemental : une commune par carré de 10 km, la plus peuplée ; pluie verglaçante de 3 h à 5 h (heure de Paris).
const instants = Array.from({ length: 43 }, (_, i) => Date.parse('2026-12-24T06:00:00Z') + i * H);
const fichier = {
  columns: { values: ['temperature_c', 'dewpoint_c', 'humidity_pct', 'precipitation_mm', 'snowfall_mm', 'cloud_low_pct', 'wind_speed_kmh'] },
  communes: [['1', 'Petite', [], 100, 45, 3, 0], ['2', 'Grande', [], 5000, 45.01, 3.01, 1], ['3', 'Loin', [], 50, 45.5, 3.5, 0]] as [string, string, string[], number, number, number, number][],
  points: [[0, 45, 3, 500], [1, 45.01, 3.01, 480]] as [number, number, number, number][],
  forecast: instants.map((t) => {
    const pluie = t === Date.parse('2026-12-25T03:00:00Z') || t === Date.parse('2026-12-25T04:00:00Z') ? 0.4 : 0;
    return [new Date(t).toISOString(), [[5, 1, 70, pluie, 0, 100, 10], [-2, -3, 92, pluie, 0, 100, 10]]] as [string, number[][]];
  }),
};
const lu = pointsDepartement(fichier, '15');
assert.deepEqual(lu.points.map((p) => p.nom).sort(), ['Grande', 'Loin']);
const grande = lu.points.find((p) => p.nom === 'Grande')!;
assert.equal(grande.nuits['2026-12-24'].length, 18);
assert.equal(heuresVerglas({ ...plageVerglas([...grande.nuits['2026-12-24']].map(Number)) }).startsWith('3h'), true, grande.nuits['2026-12-24']);
assert.throws(() => pointsDepartement({ ...fichier, columns: { values: ['x'] } }, '15'));

// Réponse : AROME d'abord, ARPEGE pour les nuits suivantes ; les heures passées ne comptent plus.
const points = (nuits: Record<string, string>): PointVerglas[] => Array.from({ length: 300 }, (_, i) => ({ id: `c${i}`, nom: `Lieu ${i}`, dep: '15', lat: 45 + i / 1000, lon: 3, alt: 300, hab: i, nuits: Object.fromEntries(Object.entries(nuits).map(([s, n]) => [s, i === 7 ? n : '0'.repeat(18)])) }));
const prets = [
  { modele: 'arome' as const, base: { passage: '2026-12-24T06:00:00Z|x', jours: ['2026-12-23', '2026-12-24'], points: points({ '2026-12-23': '0'.repeat(18), '2026-12-24': '110000000002230000' }) } },
  { modele: 'arpege' as const, base: { passage: '2026-12-24T00:00:00Z', jours: ['2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27'], points: points({ '2026-12-25': '000000000000000001' }) } },
];
const midi = Date.parse('2026-12-24T11:00:00Z');
const r = reponseVerglas(prets, 'nuit', midi)!;
assert.equal(r.verglas!.modele, 'AROME 0,01°');
assert.deepEqual(r.verglas!.nuits, ['2026-12-24', '2026-12-25', '2026-12-26']);
assert.equal(r.verglas!.de, 18);
assert.equal(r.stations[0].nom, 'Lieu 7');
assert.equal(r.stations[0].v, 3);
assert.equal(r.stations[0].moment, '5h à 8h');
assert.equal(reponseVerglas(prets, '2026-12-25', midi)!.verglas!.modele, 'ARPEGE 0,1°');
assert.equal(reponseVerglas(prets, 'nuit', Date.parse('2026-12-24T22:30:00Z'))!.verglas!.de, 23);
assert.equal(reponseVerglas([], 'nuit', midi), null);

// Textes : passent les contrôles, jamais « demain ».
const p = propositionsVerglas(r.verglas!, r.stations, 1000, 'en France', true)!.presse;
assert.match(p.titre, /\[Risque fort\] de 5h à 8h à Lieu 7 \(Cantal\)/);
assert.equal(p.sous, 'Nuit du jeudi 24 au vendredi 25 décembre, de 18 h à midi');
const calme: ReleveTemperature[] = r.stations.map((s) => ({ ...s, v: 0, moment: '' }));
assert.match(propositionsVerglas(r.verglas!, calme, 1000, 'dans le Cantal', false)!.presse.titre, /^Verglas : les heures à risque dans le Cantal\n\[Aucun risque\]/);
const controle = [
  ...verifierDonnees({ mode: r.mode, jour: -1, complete: true, jusqua: r.jusqua, debut: r.debut, nStations: r.stations.length, maintenant: midi, ecartees: [] }),
  ...verifierTextes({ titre: p.titre, sous: p.sous, pied: 'Source : prévisions de Météo-France. Couleurs interpolées.', legende: '', stations: r.stations, altMax: 1000, mode: r.mode, jour: -1, complete: true, jusqua: r.jusqua, debut: r.debut, saisiAMain: false }),
];
assert.deepEqual(controle.filter((v) => v.bloque || v.obtenus < v.points), []);
const n: NuitVerglas = r.verglas!;
assert.equal(pastilleVerglas(n)[0], 'VERGLAS');

// Fond de carte : un point à risque isolé garde sa couleur, et s'éteint avant 18 unités.
const reseau = Array.from({ length: 400 }, (_, i) => ({ x: (i % 20) * 10, y: Math.floor(i / 20) * 10, v: i === 210 ? 3 : 0 }));
const champ = garderSommets(calculerChamp(reseau, { x0: 0, y0: 0, x1: 190, y1: 190 }, 2, 0.15, 2)!, reseau, 6, 18);
const lireChamp = (x: number) => champ.val[(100 / champ.pas + 1) * champ.nx + x / champ.pas + 1];
assert.ok(lireChamp(100) > 2.9);
assert.ok(lireChamp(112) < 2 && lireChamp(112) > 0.5);
assert.ok(lireChamp(130) < 0.1);

// Palette : cinq niveaux nommés ; sujet du Studio Presse à partir de « modéré ».
assert.deepEqual(PALETTE_VERGLAS.reperes.map((x) => x.texte), ['aucun', 'faible', 'modéré', 'fort', 'sévère']);
assert.deepEqual(PALETTE_VERGLAS.rvb(3), [229, 25, 30]);
const forts = r.stations.filter((s) => s.v >= 2);
const [sujet] = sujetVerglas({ nuit: n, points: forts }, forts, 'en France', true, 1000);
assert.equal(sujet.carte, 'verglas');
assert.ok(sujet.note > 50 && sujet.note <= 100);
assert.ok(!/demain/i.test(JSON.stringify([sujet, p])));
assert.deepEqual(sujetVerglas({ nuit: n, points: [] }, [], 'en France', true, 1000), []);
console.log('Verglas : tout est bon.', sujet.titre, '|', sujet.texte, '|', pastilleVerglas(n)[1]);
