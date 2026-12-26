// Première gelée de l'hiver (Studio Presse). npx tsx --conditions=react-server scripts/selftest-premieres-gelees.ts
import assert from 'node:assert/strict';
import type { ObsSnapshot } from '../src/lib/obs/types';
import { geleesDeSaison, gelsDuFichier } from '../src/lib/carte-meteo/dernier-gel-serveur';
import habitudes from '../src/lib/carte-meteo/premieres-gelees.json';
import { ajouterJours } from '../src/lib/carte-meteo/pluie-totale';
import { bilanGelees, couleurGelee, CLASSES_GELEE, ecartEnClair, ecartGelee, gelDouteux, pointGelee, saisonGelees, sujetGelees, texteGelees, titreGelees } from '../src/lib/carte-meteo/premieres-gelees';

const h = Object.values(habitudes as Record<string, (number | null)[]>);
assert.ok(h.length > 800);
for (const [med, tot, n, sans] of h) assert.ok(n! >= 20 && n! <= 30 && sans! <= n! && (med == null || (tot != null && med >= tot && med < 333)));
assert.deepEqual(['2026-12-26', '2026-08-01', '2027-01-05', '2027-07-31'].map(saisonGelees), ['2026-08-01', '2026-08-01', '2026-08-01', '2026-08-01']);
const e = (premier: string | null, habituel: string | null) => ({ premier, habituel });
assert.equal(ecartGelee(e('2026-12-08', '2026-12-10')), -2);
assert.equal(ecartGelee(e('2027-01-04', '2026-12-26')), 9);
assert.equal(ecartEnClair(e('2026-12-08', '2026-12-10')), '2 jours plus tôt que d’habitude');
assert.equal(ecartEnClair(e(null, '2026-12-01')), 'date habituelle : 1er décembre');
assert.deepEqual([-15, -14, -5, -4, 0, 4, 5, 14, 15].map((d) => CLASSES_GELEE.findIndex((c) => c.couleur === couleurGelee(e(ajouterJours('2026-12-10', d), '2026-12-10')))), [0, 1, 1, 2, 2, 2, 3, 3, 4]);
assert.equal(couleurGelee(e(null, '2026-12-01')), CLASSES_GELEE[5].couleur);

// Un gel bien trop précoce et isolé est écarté ; confirmé par une voisine, il est gardé.
const p = (id: string, lat: number, premier: string) => ({ id, lat, lon: 2, premier });
assert.equal(gelDouteux(p('a', 45, '2026-09-10'), '2026-10-15', [p('a', 45, '2026-09-10'), p('b', 45.1, '2026-11-02')]), true);
assert.equal(gelDouteux(p('a', 45, '2026-09-10'), '2026-10-15', [p('b', 45.1, '2026-09-11')]), false);
assert.equal(gelDouteux(p('a', 45, '2026-10-06'), '2026-10-15', []), false);

const colonnes = ['NUM_POSTE', 'NOM_USUEL', 'LAT', 'LON', 'ALTI', 'AAAAMMJJ', 'TN'];
const lignes = [''];
const poste = (id: string, nom: string, tn: (d: string) => number | null) => {
  for (let d = '2025-01-01'; d <= '2026-12-22'; d = ajouterJours(d, 1)) lignes.push([id, nom, 42.7, 2.8, 42, d.replace(/-/g, ''), tn(d) ?? ''].join(';'));
};
poste('66136001', 'PERPIGNAN', (d) => (['2026-01-07', '2026-12-08', '2026-12-20'].includes(d) ? -0.5 : 4));
poste('66002', 'RECENTE', (d) => (d === '2026-01-07' ? -1 : 4));
poste('66003', 'JAMAIS', (d) => (d === '2026-01-07' ? -1 : 6));
poste('66004', 'TROUS', (d) => (d > '2026-10-10' && d < '2026-10-20' ? null : d === '2026-12-08' ? -1 : 4));
poste('66005', 'INCONNUE', () => -1);
const stations = gelsDuFichier(lignes, (n) => colonnes.indexOf(n), '66', '2025-01-01', '2026-08-01');
const snap: ObsSnapshot = { updatedAt: '2026-12-26T09:00:00Z', source: 'essai', errors: [], stations: [], obs: {} };
for (const { id } of stations) {
  snap.stations.push({ id, name: id, dept: '66', kind: 'principale' });
  snap.obs[id] = Array.from({ length: 96 }, (_, i) => {
    const time = new Date(Date.parse('2026-12-26T09:00:00Z') - (95 - i) * 3_600_000).toISOString();
    return { time, t: 6, tn: id === '66002' && ['2026-12-24T05', '2026-12-25T05'].includes(time.slice(0, 13)) ? -0.3 : 5 };
  });
}
async function suite() {
  const hab = { '66136001': [131, 97, 30, 1], '00066002': [null, 140, 30, 20], '00066003': [147, 97, 30, 0], '00066004': [131, 97, 30, 0] };
  const r = await geleesDeSaison({ debut: '2025-01-01', stations }, snap, {}, Date.parse('2026-12-26T09:20:00Z'), async () => null, hab);
  assert.deepEqual(Object.fromEntries(r.stations.map((s) => [s.id, [s.premier, s.habituel]])), { '66136001': ['2026-12-08', '2026-12-10'], '66002': ['2026-12-24', null], '66003': [null, '2026-12-26'] });
  const b = bilanGelees(r, r.stations, r.stations)!;
  assert.equal(titreGelees(b).replace(/\s/g, ' '), 'Première gelée de l’hiver Perpignan : le 8 décembre');
  assert.deepEqual([b.part, b.gelees, b.ecart], [67, 2, null]);
  assert.deepEqual(r.stations.map((s) => pointGelee(s)).map((x) => [x.grand, x.petit]), [['8 déc.', '2 j plus tôt'], ['24 déc.', 'rare ici'], ['pas encore', '']]);
  assert.doesNotMatch(texteGelees(b, 'en France', r.stations), /undefined|NaN|null/);
  assert.equal(sujetGelees(b, 'en France')[0].note, 47);
  assert.equal(sujetGelees({ ...b, jour: '2026-12-09' }, 'en France')[0].note, 72);
  assert.equal(sujetGelees({ ...b, jour: '2027-05-09' }, 'en France').length, 0);
  console.log('Première gelée : ok');
}
void suite();
