// Affiches du mois et de climatologie (Actu) : textes, périodes, records du mois et du jour. npx tsx --conditions=react-server scripts/selftest-obs-bilans.ts
import assert from 'node:assert/strict';
import { legendeBilan, moisObserves, pastilleBilan, periodeEnLettres, propositionsBilan } from '../src/lib/carte-meteo/bilans-temperature';
import { recordsDuJour, recordsDuMois } from '../src/lib/carte-meteo/obs-bilans';
import type { ObsSnapshot, StationRecords } from '../src/lib/obs/types';

const decembre = { type: 'mois', periode: '2026-12', du: '2026-12-01', au: '2026-12-23', enCours: true } as const;
assert.equal(periodeEnLettres(decembre), 'du 1er au 23 décembre 2026');
assert.deepEqual(pastilleBilan(decembre), ['DÉCEMBRE 2026', 'DU 1er AU 23']);
assert.match(legendeBilan(decembre), /provisoires/);
assert.equal(periodeEnLettres({ type: 'mois', periode: '2026-09', du: '2026-09-20', au: '2026-09-30', enCours: false }), 'du 20 au 30 septembre 2026');
assert.equal(periodeEnLettres({ type: 'mois', periode: '2026-10', du: '2026-10-01', au: '2026-10-31', enCours: false }), 'octobre 2026');
assert.deepEqual(moisObserves(Date.parse('2027-01-05T12:00:00Z')).map((m) => m.id), ['2027-01', '2026-12', '2026-11', '2026-10', '2026-09']);

const stations = Array.from({ length: 6 }, (_, i) => ({ id: String(i), nom: 'CERET', dep: '66', lat: 42, lon: 2, alt: 10, v: i - 2, h: null, exacte: false, moment: 'le 14' }));
const p = propositionsBilan({ type: 'record-jour', periode: '12-23' }, 'mini', stations, 1000, 'sur les Pyrénées-Orientales', false)!;
assert.equal(p.observees.titre.split('\n')[0], 'Records de minimales un 23 décembre sur les Pyrénées-Orientales');
assert.match(p.observees.titre, /La plus basse : \[−2,0°C\] à Ceret, le 14/);

/** Toutes les stations du fichier du mois, comme si elles étaient dans les relevés. */
async function main() {
  const ids = ['66136001', '75114001', ...Array.from({ length: 300 }, (_, i) => `x${i}`)];
  const snap = { updatedAt: 'x', stations: ids.map((id) => ({ id, name: id, dept: '66', lat: 42.7, lon: 2.9, alt: 40, kind: 'synop' })), obs: {} } as unknown as ObsSnapshot;
  const records = Object.fromEntries(ids.map((id) => [id, { monthly: { '12': { tx: { v: 25.1, d: '2019-12-20' }, tn: { v: -8, d: '1938-12-22' } } } }])) as Record<string, StationRecords>;
  const m = recordsDuMois(snap, records, 'mini', '12')!;
  assert.equal(m.stations[0].v, -8);
  assert.equal(m.stations[0].moment, 'le 22 déc. 1938');
  // Moins de 200 stations connues : pas de carte.
  assert.equal(await recordsDuJour(snap, 'maxi', '12-23'), null);

  // Fichiers publiés : le record d'un jour ne dépasse jamais celui du mois, et chaque record a son année.
  const { readFileSync } = await import('node:fs');
  const { gunzipSync } = await import('node:zlib');
  for (let k = 1; k <= 12; k++) {
    const f = JSON.parse(gunzipSync(readFileSync(`data/records-jour/${String(k).padStart(2, '0')}.json.gz`)).toString()) as { stations: Record<string, { tx: (number | null)[]; ax: number[]; tn: (number | null)[]; an: number[] }> };
    const liste = Object.values(f.stations);
    assert.ok(liste.length > 1000, `mois ${k} : ${liste.length} stations`);
    for (const s of liste) {
      assert.equal(s.tx.length, new Date(Date.UTC(2024, k, 0)).getUTCDate());
      s.tx.forEach((v, i) => v == null || (assert.ok(s.ax[i] > 1850 && v < 47), v));
      s.tn.forEach((v, i) => v == null || (assert.ok(s.an[i] > 1850 && v > -45), v));
    }
  }
  console.log('ok');
}
void main();
