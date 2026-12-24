// Depuis quand il n'a pas gelé (Actu, Studio Presse) : lecture des fichiers, calcul, textes, palette, sujet. npx tsx --conditions=react-server scripts/selftest-dernier-gel.ts
import assert from 'node:assert/strict';
import type { ObsSnapshot } from '../src/lib/obs/types';
import { gelAncien, gelsDuFichier, joursSansGel, type StationGel } from '../src/lib/carte-meteo/dernier-gel-serveur';
import { debutSaison, dureeSansGel, ecrireGel, momentGel, pasEncoreGele, pastilleGel, propositionsGel, type SansGel } from '../src/lib/carte-meteo/dernier-gel';
import { ajouterJours } from '../src/lib/carte-meteo/pluie-totale';
import { PALETTE_GEL } from '../src/lib/carte-meteo/palettes-affiche';
import { verifierTextes } from '../src/lib/carte-meteo/affiche-controle';
import { sujetsPresse, type DonneesPresse } from '../src/lib/carte-meteo/studio-presse';

const simple = (t: string) => t.replace(/\s/g, ' ');
// Fichier de Météo-France : une ligne par jour.
const colonnes = ['NUM_POSTE', 'NOM_USUEL', 'LAT', 'LON', 'ALTI', 'AAAAMMJJ', 'TN'];
const lignes: string[] = [];
const poste = (id: string, nom: string, de: string, a: string, tn: (d: string) => number | null) => {
  for (let d = de; d <= a; d = ajouterJours(d, 1)) lignes.push([id, nom, 42.5, 2.7, 100, d.replace(/-/g, ''), tn(d) ?? ''].join(';'));
};
poste('66001', 'CERET', '2025-01-01', '2026-12-22', (d) => (d === '2026-01-07' ? -0.4 : 5));
poste('66002', 'CAP BEAR', '2025-01-01', '2026-12-22', () => 6);
poste('66003', 'PRADES', '2025-01-01', '2026-12-22', (d) => (d === '2026-12-20' ? 0 : 3));
poste('66004', 'TROUS', '2025-01-01', '2026-12-22', (d) => (d === '2026-01-07' ? -2 : d > '2026-02-01' && d < '2026-02-12' ? null : 4));
poste('66005', 'ETE', '2025-01-01', '2026-12-22', (d) => (d === '2026-01-07' ? -2 : d > '2026-07-01' && d < '2026-08-12' ? null : 4));
poste('66006', 'FERME', '2025-01-01', '2025-03-01', () => 4);
poste('66007', 'RECENT', '2025-11-01', '2026-12-22', () => 4);
const s = new Map(gelsDuFichier(['', ...lignes], (n) => colonnes.indexOf(n), '66', '2025-01-01').map((x) => [x.id, x]));
assert.deepEqual([s.get('66001')!.gel, s.get('66001')!.trous, s.get('66001')!.fin], ['2026-01-07', 0, '2026-12-22']);
assert.equal(s.get('66002')!.gel, null);
assert.equal(s.get('66003')!.gel, '2026-12-20', '0,0 compte comme un gel');
assert.equal(s.get('66004')!.trous, 10);
assert.equal(s.get('66005')!.trous, 0, 'les jours d’été sans mesure ne comptent pas');

// Relevés arrivés depuis : Prades a gelé la nuit du 23 au 24, les autres non.
const snap: ObsSnapshot = { updatedAt: '2026-12-24T09:00:00Z', source: 'essai', errors: [], stations: [], obs: {} };
for (const id of s.keys()) {
  if (id === '66006') continue;
  snap.stations.push({ id, name: id, dept: '66', kind: 'principale' });
  snap.obs[id] = Array.from({ length: 60 }, (_, i) => {
    const time = new Date(Date.parse('2026-12-24T09:00:00Z') - (59 - i) * 3_600_000).toISOString();
    return { time, t: 6, tn: id === '66003' && time === '2026-12-24T05:00:00.000Z' ? -0.1 : 5 };
  });
}
async function suite() {
  const maintenant = Date.parse('2026-12-24T09:20:00Z');
  const r = await joursSansGel({ debut: '2025-01-01', stations: [...s.values()] as StationGel[] }, snap, {}, maintenant, async () => null);
  const v = Object.fromEntries(r.stations.map((x) => [x.id, x.v]));
  assert.deepEqual(v, { '66001': 351, '66002': 722, '66003': 0, '66005': 351 }, 'trous, poste fermé et poste récent écartés');
  // Fichier en retard : l'archive des observations comble les jours d'avant les relevés horaires, gel compris.
  const retard = { ...s.get('66001')!, fin: '2026-12-15' };
  const comble = await joursSansGel({ debut: '2025-01-01', stations: [retard] }, snap, {}, maintenant, async (d) => ({ '66001': { tn: d === '2026-12-18' ? -1 : 4, n: 24 } }));
  assert.equal(comble.stations[0].v, 6);
  assert.equal((await joursSansGel({ debut: '2025-01-01', stations: [retard] }, snap, {}, maintenant, async () => null)).stations.length, 0);

  const g: SansGel = r.gel;
  assert.deepEqual(g, { jour: '2026-12-24' });
  assert.deepEqual([351, 1, 0, 3222, 1461].map(ecrireGel), [['351', 'jours'], ['1', 'jour'], ['gel', 'ce jour'], ['8', 'ans'], ['4', 'ans']]);
  assert.equal(momentGel('2026-01-07', '2025-01-01', g.jour), 'depuis le 7 janvier 2026');
  assert.equal(momentGel('2026-12-01', '2025-01-01', g.jour), 'depuis le 1er décembre 2026');
  assert.equal(momentGel(null, '2018-06-12', g.jour), 'au moins : mesures depuis juin 2018');
  assert.deepEqual([dureeSansGel(3222, 'depuis le 27 février 2018'), dureeSansGel(722, momentGel(null, '2025-01-01', g.jour)), dureeSansGel(1)], ['8 ans et 9 mois', 'au moins 722 jours', '1 jour']);
  // Archives d'avant : le vrai dernier gel, seulement si elles vont jusqu'au début des fichiers lus chaque jour.
  const vieux = { fin: '2024-12-31', stations: { a: ['2018-02-27', '2018-02-27'], b: [null, '2018-06-12'] } };
  assert.deepEqual(gelAncien('a', '2025-01-01', vieux), { gel: '2018-02-27', debut: '2018-02-27' });
  assert.deepEqual(gelAncien('b', '2025-01-01', vieux), { gel: null, debut: '2018-06-12' });
  assert.deepEqual(gelAncien('a', '2026-01-01', vieux), { gel: null, debut: '2026-01-01' });
  assert.equal(pastilleGel(g)[1], 'AU 24 DÉC.');
  assert.deepEqual([debutSaison('2026-12-24'), debutSaison('2027-02-01')], ['2026-07-01', '2026-07-01']);
  assert.deepEqual([pasEncoreGele(351, g.jour), pasEncoreGele(40, g.jour)], [true, false]);

  const p = propositionsGel(g, r.stations.filter((x) => x.v < 700), 1000, 'sur les Pyrénées-Orientales', false)!.observees;
  assert.equal(p.titre, 'Depuis quand il n’a pas gelé sur les Pyrénées-Orientales\n[351 jours] sans gel à Ceret\nGel ces 7 derniers jours : [33 %] des stations');
  assert.match(propositionsGel(g, r.stations, 1000, 'en France', true)!.observees.titre, /^Depuis quand il n’a pas gelé\n\[Au moins 722 jours\] sans gel au Cap Bear \(Pyrénées-Orientales\)/);
  assert.match(propositionsGel(g, r.stations.map((x) => ({ ...x, v: 0 })), 1000, 'en France', true)!.observees.titre, /Il a gelé \[partout\]/);
  assert.ok(!/demain|hier\b/i.test(p.titre + p.sous));
  const base = Array.from({ length: 6 }, (_, i) => ({ ...r.stations[i % 4], v: 10 * i }));
  const controle = verifierTextes({ titre: p.titre, sous: p.sous, pied: 'Météo-France, interpolées', legende: '', stations: base, altMax: 1000, mode: 'direct', jour: 0, complete: false, jusqua: '2026-12-24T09:00:00Z', saisiAMain: false });
  assert.deepEqual(controle.filter((x) => x.obtenus < x.points).map((x) => x.libelle), []);

  // Palette : bleu pour un gel récent, crème vers un mois, rouge après un an ; la table du fond donne les mêmes couleurs que les bulles.
  const [a, m, z] = [0, 30, 365].map(PALETTE_GEL.rvb);
  assert.ok(a[2] > a[0] + 80 && Math.min(...m) > 215 && z[0] > z[2] + 120);
  const table = PALETTE_GEL.table();
  for (const j of [0, 3, 20, 100, 351, 3222]) {
    const i = Math.round((PALETTE_GEL.convertir!(j) - PALETTE_GEL.tableMin) / PALETTE_GEL.tablePas) * 3;
    PALETTE_GEL.rvb(j).forEach((c, k) => assert.ok(Math.abs(c - table[i + k]) <= 4));
  }

  const d: DonneesPresse = { jusqua: '2026-12-24T09:00:00Z', sansGel: g, jour: '2026-12-24', hier: '2026-12-23', finPluie: '2026-12-22', stations: [], records: [], menaces: [], marees: [] };
  const st = (gel: number, i: number) => ({ nom: ['CERET', 'EUS', 'ELNE'][i], dep: '66', lat: 42.7, lon: 2.9, alt: 40, gel, gelm: 'depuis le 7 janvier 2026' });
  const sujet = (l: number[], jour = d.jour) => sujetsPresse({ ...d, jour }, l.map(st), [], 'sur les Pyrénées-Orientales', false).find((x) => x.id === 'sans-gel');
  assert.equal(simple(sujet([351, 12, 200])!.titre), 'Sur les Pyrénées-Orientales : pas encore de gel cette saison pour 2 stations sur 3');
  assert.equal(simple(sujet([351, 12, 3])!.titre), 'Sur les Pyrénées-Orientales : pas encore de gel cette saison pour 1 station sur 3');
  assert.match(simple(sujet([351, 300, 200])!.titre), /^Toujours pas de gel cette saison/);
  assert.match(simple(sujet([351, 12, 3])!.texte), /351 jours sans gel à Ceret \(depuis le 7 janvier 2026\)/);
  assert.equal(sujet([5, 12, 3]), undefined);
  assert.equal(sujet([351, 300, 200], '2026-07-14'), undefined);
  console.log('dernier gel : ok');
}
suite().catch((e) => {
  console.error(e);
  process.exit(1);
});
