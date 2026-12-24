// Depuis combien de jours il n'a pas plu (Actu, Studio Presse) : calcul, textes, palette, sujet. npx tsx --conditions=react-server scripts/selftest-sans-pluie.ts
import assert from 'node:assert/strict';
import type { ObsSnapshot } from '../src/lib/obs/types';
import { joursSansPluie } from '../src/lib/carte-meteo/sans-pluie-serveur';
import { dureeSansPluie, ecrireSec, momentPluie, pastilleSec, propositionsSec } from '../src/lib/carte-meteo/sans-pluie';
import { ajouterJours, joursEntre } from '../src/lib/carte-meteo/pluie-totale';
import { partStations } from '../src/lib/carte-meteo/dernier-gel';
import { PALETTE_SEC } from '../src/lib/carte-meteo/palettes-affiche';
import { verifierTextes } from '../src/lib/carte-meteo/affiche-controle';
import { sujetsPresse, type DonneesPresse } from '../src/lib/carte-meteo/studio-presse';

const debut = '2025-11-20';
const fin = '2026-12-22';
const N = 400;
const maintenant = Date.parse('2026-12-24T10:20:00Z');
const snap: ObsSnapshot = { updatedAt: '2026-12-24T10:00:00Z', source: 'essai', errors: [], stations: [], obs: {} };
/** Pluies par jour, puis pluie horaire (mm) des dernières 96 heures à certaines heures ; `lat` éloigne les groupes de voisines. */
const station = (id: string, pluies: Record<string, number | null>, o: { lat?: number; horaire?: Record<string, number>; heures?: number; arret?: number } = {}) => {
  const rr: (number | null)[] = Array(N).fill(0);
  for (const [d, v] of Object.entries(pluies)) rr[joursEntre(debut, d)] = v;
  for (let i = joursEntre(debut, fin) + 1; i < N; i++) rr[i] = null;
  snap.stations.push({ id, name: id, dept: '66', kind: 'principale' });
  snap.obs[id] = Array.from({ length: 96 }, (_, i) => Date.parse('2026-12-24T10:00:00Z') - (95 - i) * 3_600_000)
    .filter((t) => t <= maintenant - (o.arret ?? 0) * 3_600_000)
    .map((t) => new Date(t).toISOString())
    .map((time) => ({ time, rr1: o.horaire?.[time.slice(0, 13)] ?? 0 }));
  return { id, nom: id, dep: '66', lat: o.lat ?? 42.7, lon: 2.9, alt: 40, rr };
};
const stations = [
  station('SEC', { '2026-11-30': 12, '2026-12-10': 0.8 }, { lat: 42.1 }),
  station('NUIT', { '2026-11-30': 12 }, { lat: 43.1, horaire: { '2026-12-24T03': 2.4 } }),
  station('MATIN', { '2026-11-30': 12 }, { lat: 44.1, horaire: { '2026-12-24T08': 0.6, '2026-12-24T09': 0.4 } }),
  station('TROU', { '2026-11-30': 12, '2026-12-05': null }, { lat: 45.1 }),
  station('ARRET', { '2026-11-30': 12 }, { lat: 46.1, arret: 8 }),
  station('JAMAIS', {}, { lat: 47.1 }),
  // Pluviomètre bouché : ses quatre voisines ont reçu 30 mm le 15 décembre.
  station('BOUCHE', { '2026-10-01': 5 }, { lat: 49.0 }),
  ...[1, 2, 3, 4].map((k) => station(`V${k}`, { '2026-12-15': 30 }, { lat: 49 + k * 0.03 })),
];
const r = joursSansPluie({ debut, fin, stations }, snap, maintenant);
const v = Object.fromEntries(r.stations.map((s) => [s.id, s.v]));
assert.equal(r.info.jour, '2026-12-24');
assert.deepEqual(v, { SEC: 24, NUIT: 1, MATIN: 0, JAMAIS: 399, V1: 9, V2: 9, V3: 9, V4: 9 }, '0,8 mm ne compte pas ; jour manquant, station arrêtée et pluviomètre bouché écartés');
assert.deepEqual(r.bouches.map((s) => s.id), ['BOUCHE']);
const moment = Object.fromEntries(r.stations.map((s) => [s.id, s.moment]));
assert.equal(moment.SEC, 'depuis le 30 novembre');
assert.equal(moment.MATIN, '');
assert.equal(moment.JAMAIS, 'au moins : mesures depuis novembre 2025');
assert.equal(joursSansPluie({ debut, fin, stations }, snap, Date.parse('2026-12-24T05:00:00Z')).info.jour, '2026-12-23', 'avant 6 h UTC, la journée de pluie est celle de la veille');

assert.equal(momentPluie('2026-12-01', debut, '2026-12-24'), 'depuis le 1er décembre');
assert.equal(momentPluie('2026-12-20', debut, '2027-01-04'), 'depuis le 20 décembre 2026');
assert.deepEqual([24, 1, 0].map(ecrireSec), [['24', 'jours'], ['1', 'jour'], ['pluie', 'ce jour']]);
assert.deepEqual([dureeSansPluie(399, moment.JAMAIS), dureeSansPluie(1)], ['au moins 399 jours', '1 jour']);
assert.deepEqual([partStations(1521, 1522), partStations(1, 1522), partStations(0, 9), partStations(9, 9)], [99, 1, 0, 100]);
const info = { jour: '2026-12-24' };
assert.deepEqual(pastilleSec(info), ['SANS PLUIE', 'AU 24 DÉC.']);

const p = propositionsSec(info, r.stations.filter((s) => s.v < 100), 1000, 'en France', true)!.observees;
assert.equal(p.titre, 'Depuis combien de jours il n’a pas plu\n[24 jours] sans pluie à Sec (Pyrénées-Orientales)\nPluie ces 7 derniers jours : [29 %] des stations');
assert.match(propositionsSec(info, r.stations.map((s) => ({ ...s, v: 0 })), 1000, 'en France', true)!.observees.titre, /Il a plu \[partout\]/);
assert.ok(!/demain|hier\b/i.test(p.titre + p.sous));
const controle = verifierTextes({ titre: p.titre, sous: p.sous, pied: 'Météo-France, interpolées', legende: '', stations: r.stations, altMax: 1000, mode: 'direct', jour: 0, complete: false, jusqua: '2026-12-24T10:00:00Z', saisiAMain: false });
assert.deepEqual(controle.filter((x) => x.obtenus < x.points).map((x) => x.libelle), []);

// Palette : bleu quand il vient de pleuvoir, crème vers une semaine, brun quand la sécheresse dure.
const [a, m, z] = [0, 7, 90].map(PALETTE_SEC.rvb);
assert.ok(a[2] > a[0] + 80 && Math.min(...m) > 215 && z[0] > z[2] + 100);

const d: DonneesPresse = { jusqua: '2026-12-24T10:00:00Z', jour: '2026-12-24', hier: '2026-12-23', finPluie: '2026-12-22', stations: [], records: [], menaces: [], marees: [] };
const st = (sec: number, i: number) => ({ nom: ['CERET', 'EUS', 'ELNE'][i], dep: '66', lat: 42.7, lon: 2.9, alt: 40, sec, secm: `depuis le ${ajouterJours('2026-12-24', -sec)}` });
const sujet = (l: number[]) => sujetsPresse(d, l.map(st), [], 'sur les Pyrénées-Orientales', false).find((x) => x.id === 'sans-pluie');
assert.equal(sujet([24, 3, 16])!.titre.replace(/\s/g, ' '), 'Sur les Pyrénées-Orientales : pas de pluie depuis 15 jours ou plus pour 2 stations sur 3');
assert.match(sujet([24, 3, 16])!.texte.replace(/\s/g, ' '), /24 jours sans pluie à Ceret/);
assert.equal(sujet([5, 3, 2]), undefined);
console.log('sans pluie : ok');
