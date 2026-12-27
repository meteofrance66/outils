// Variation de la température en 24 heures (Actu, Studio Presse) : calcul, textes, contrôle, sujet. npx tsx --conditions=react-server scripts/selftest-variation-24h.ts
import assert from 'node:assert/strict';
import type { HourlyObs, ObsSnapshot, SixObs } from '../src/lib/obs/types';
import { variation24h } from '../src/lib/carte-meteo/obs-variation';
import { ecartMoyen } from '../src/lib/carte-meteo/ecart-normale';
import { heuresVariation, pastilleVariation, periodeCourte, periodeVariation, propositionsVariation, queLaVeille } from '../src/lib/carte-meteo/variation-24h';
import { verifierTextes } from '../src/lib/carte-meteo/affiche-controle';
import { sujetsPresse, type DonneesPresse } from '../src/lib/carte-meteo/studio-presse';

const simple = (t: string) => t.replace(/\s/g, ' ');
const obs = (h: string, t?: number): HourlyObs => ({ time: h, t });
const [veille, avant, h13, h14] = ['2026-12-23T13:00:00Z', '2026-12-23T12:00:00Z', '2026-12-24T12:00:00Z', '2026-12-24T13:00:00Z'];
const N = 80;
const snap: ObsSnapshot = { updatedAt: h14, source: 'essai', errors: [], stations: [], obs: {} };
for (let i = 0; i < N; i++) {
  const id = `s${i}`;
  snap.stations.push({ id, name: `POSTE ${i}`, dept: '66', lat: 42.5 + (i % 10) * 0.02, lon: 2.4 + i * 0.005, alt: i === 7 ? 1700 : 100, kind: 'principale' });
  snap.obs[id] = [obs(avant, 9), obs(veille, 10), obs(h13, 7), obs(h14, i === 5 ? 1.8 : 6)];
}
// Un poste sans relevé la veille : absent. Un capteur défaillant la veille : écarté, au lieu d'une « hausse » de 36 degrés.
snap.obs.s1 = [obs(h13, 7), obs(h14, 6)];
snap.obs.s2 = [obs(veille, -30), obs(h14, 6)];
const r = variation24h(snap, {})!;
const v = new Map(r.stations.map((s) => [s.id, s]));
assert.deepEqual(r.variation, { de: new Date(veille).toISOString(), a: new Date(h14).toISOString() });
assert.equal(v.get('s0')!.v, -4);
assert.equal(v.get('s5')!.v, -8.2);
assert.equal(v.get('s7')!.alt, 1700, 'l’altitude reste celle de la station');
assert.ok(!v.has('s1') && !v.has('s2') && r.stations.length === N - 2 && r.ecartees.some((e) => e.nom === 'POSTE 2'));
// Dernière heure reçue par quelques postes seulement : toute la carte reste sur l'heure d'avant ; les relevés de 6 minutes la complètent.
const tot: ObsSnapshot = { ...snap, obs: Object.fromEntries(Object.entries(snap.obs).map(([id, l], i) => [id, i < 10 ? l : l.filter((o) => o.time !== h14)])) };
assert.equal(variation24h(tot, {})!.variation!.a, new Date(h13).toISOString());
const six: Record<string, SixObs[]> = Object.fromEntries(snap.stations.map((s) => [s.id, [{ time: h14, t: 5 }, { time: '2026-12-24T13:12:00Z', t: 3 }]]));
const complete = variation24h(tot, six)!;
assert.equal(complete.variation!.a, new Date(h14).toISOString());
assert.equal(complete.stations.find((s) => s.id === 's40')!.v, -5);
assert.equal(variation24h({ ...snap, obs: {} }, {}), null);

const d = r.variation!;
assert.equal(queLaVeille(d), 'mercredi à la même heure');
assert.equal(periodeVariation(d), 'entre mercredi 23 décembre 14h00 et jeudi 24 décembre 14h00');
assert.equal(periodeCourte(d), 'de mercredi 23 à jeudi 24 décembre, à 14h00');
assert.equal(periodeCourte({ de: '2026-10-01T08:00:00Z', a: '2026-10-02T08:00:00Z' }), 'de jeudi 1er à vendredi 2 octobre, à 10h00');
assert.match(periodeCourte({ de: '2026-11-30T13:00:00Z', a: '2026-12-01T13:00:00Z' }), /^entre lundi 30 novembre 14h00 et mardi 1er décembre 14h00$/);
assert.equal(pastilleVariation(d)[0], 'EN 24 HEURES');
// Passage à l'heure d'été : 24 heures plus tôt, l'horloge affichait une heure de moins.
assert.equal(queLaVeille({ de: '2026-03-28T12:00:00Z', a: '2026-03-29T12:00:00Z' }), 'samedi');

const p = propositionsVariation(d, r.stations, 1000, 'en France', true)!.observees;
assert.match(p.titre, /^Plus froid que mercredi à la même heure\nEn moyenne : \[−4,1°C\]\nLa plus forte baisse : \[−8,2°C\] à Poste 5 \(Pyrénées-Orientales\)$/);
assert.ok(!/demain|hier/i.test(p.titre + p.sous));
const doux = r.stations.map((s) => ({ ...s, v: -s.v }));
assert.match(propositionsVariation(d, doux, 1000, 'sur les Pyrénées-Orientales', false)!.observees.titre, /^Plus chaud que mercredi à la même heure sur les Pyrénées-Orientales\nEn moyenne : \[\+4,1°C\]\nLa plus forte hausse : \[\+8,2°C\] à Poste 5$/);
assert.match(propositionsVariation(d, r.stations.map((s, i) => ({ ...s, v: i % 2 ? 0.4 : -0.3 })), 1000, 'en France', true)!.observees.titre, /^Température presque stable en 24 heures\n/);
// Moyenne nulle, mais de nettes hausses et baisses : pas « stable ».
assert.match(propositionsVariation(d, r.stations.map((s, i) => ({ ...s, v: i % 2 ? 4 : -4 })), 1000, 'en France', true)!.observees.titre, /^Hausses et baisses en 24 heures\nLa plus forte hausse : \[\+4,0°C\].*\nLa plus forte baisse : \[−4,0°C\]/);
const verifier = (titre: string) => verifierTextes({ titre, sous: p.sous, pied: 'Météo-France, interpolées', legende: '', stations: r.stations, altMax: 1000, mode: 'direct', jour: 0, complete: false, jusqua: r.jusqua, debut: r.debut, saisiAMain: false, admises: [ecartMoyen(r.stations, 1000)!] });
assert.deepEqual(verifier(p.titre).filter((x) => x.obtenus < x.points).map((x) => x.libelle), []);
assert.ok(verifier(p.titre.replace('−4,1', '−7,7')).some((x) => x.bloque));

// Studio Presse : un sujet seulement si le changement est net.
const base: DonneesPresse = { jusqua: h14, variation: d, jour: '2026-12-24', hier: '2026-12-23', finPluie: '2026-12-22', stations: [], records: [], menaces: [], marees: [] };
const st = (dt: number, i: number) => ({ nom: `POSTE ${i}`, dep: '66', lat: 42.7, lon: 2.9, alt: 40, dt });
const s = sujetsPresse(base, [-5, -6, -4].map(st), [], 'en France', true).find((x) => x.id === 'variation')!;
assert.equal(simple(s.titre), '5,0°C de moins que mercredi à la même heure en France');
assert.match(simple(s.texte), /Les plus fortes baisses : −6,0°C à Poste 1/);
assert.equal(s.carte, 'variation');
assert.ok(!sujetsPresse(base, [-1, 1, 2].map(st), [], 'en France', true).some((x) => x.id === 'variation'));
// 48 et 72 heures : deux et trois jours plus tôt, avec le bon jour dans le titre.
const long: ObsSnapshot = { ...snap, obs: Object.fromEntries(snap.stations.map((x) => [x.id, [obs('2026-12-21T13:00:00Z', 1), obs('2026-12-22T13:00:00Z', 12), obs(veille, 10), obs(h14, 6)]])) };
const [q, w] = [variation24h(long, {}, 48)!, variation24h(long, {}, 72)!];
assert.deepEqual([q.stations[0].v, w.stations[0].v, heuresVariation(q.variation!), heuresVariation(w.variation!)], [-6, 5, 48, 72]);
assert.match(propositionsVariation(q.variation!, q.stations, 1000, 'en France', true)!.observees.titre, /^Plus froid que mardi à la même heure\n/);
assert.match(propositionsVariation(w.variation!, w.stations, 1000, 'en France', true)!.observees.titre, /^Plus chaud que lundi à la même heure\n/);
assert.equal(pastilleVariation(w.variation!)[0], 'EN 72 HEURES');
assert.equal(variation24h(snap, {}, 72), null, 'sans relevé trois jours plus tôt, pas de carte');
console.log('variation en 24 heures : ok');
