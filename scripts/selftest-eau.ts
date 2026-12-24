// Carte « Pluie moins évaporation » (Actu, Studio Presse) : bilan de chaque année, périodes, zone, textes, contrôle, couleurs.
// npx tsx --conditions=react-server scripts/selftest-eau.ts
import assert from 'node:assert/strict';
import { bilanJamais, bornesJamais, ecrireJamais, legendeJamais, pastilleJamais, phraseRangJamais, propositionsEau, resumeJamais, sujetJamais, valeurJamais, verifierJamais, type RapportJamais } from '../src/lib/carte-meteo/jamais-vu';
import { valeursEau } from '../src/lib/carte-meteo/jamais-vu-sim';
import { comparer } from '../src/lib/carte-meteo/depot-sim';
import { paletteJamais } from '../src/lib/carte-meteo/palettes-affiche';

const simple = (t: string) => t.replace(/[^\S\n]/g, ' ');
const b = (id: string, max: string) => Object.values(bornesJamais(id, '1959-01-01', max)).join(' ');
// La saison en cours dès son deuxième mois, sinon la dernière en entier ; toujours moins d'un an.
assert.deepEqual(['2026-12-22', '2027-02-10', '2027-04-02', '2026-09-20', '2026-10-01'].map((m) => b('recharge', m)), ['2026-09-01 2026-12-22', '2026-09-01 2027-02-10', '2026-09-01 2027-03-31', '2025-09-01 2026-03-31', '2026-09-01 2026-10-01']);
assert.deepEqual(['2026-12-22', '2026-07-14', '2026-04-20', '2026-08-31'].map((m) => b('pousse', m)), ['2026-04-01 2026-08-31', '2026-04-01 2026-07-14', '2025-04-01 2025-08-31', '2026-04-01 2026-08-31']);

// Sommes depuis le 1er janvier : pluie de 1 mm par jour, évaporation de 2 mm (dixièmes) ; la deuxième maille reçoit 3 mm. 2026 : pluie divisée par deux.
const N = 2;
const lire = async (dossier: 'rr' | 'etp', cle: string) => {
  const l: number[] = [];
  for (let a = 1958; a <= 2026; a++) {
    const jours = Math.round((Date.UTC(a, Number(cle.slice(0, 2)) - 1, Number(cle.slice(3))) - Date.UTC(a, 0, 1)) / 86_400_000) + 1;
    for (let i = 0; i < N; i++) l.push(a === 1958 ? -2_147_483_648 : jours * (dossier === 'etp' ? 20 : (i ? 30 : 10) * (a === 2026 ? 0.5 : 1)));
  }
  return new Int32Array(l);
};
(async () => {
  const [du, au] = ['2026-10-01', '2026-12-19'];
  const { premiere, v, pluie } = await valeursEau(du, au, 1958, N, lire);
  assert.equal(premiere, 1959);
  // 80 jours : 80 − 160 et 240 − 160 mm ; en 2026, 40 − 160 et 120 − 160 mm (centièmes).
  assert.deepEqual([...v.slice(0, 2), ...v.slice(-2), ...pluie.slice(-2)], [-8000, 8000, -12000, -4000, 4000, 12000]);
  const { mailles, ...reste } = comparer(v, N, premiere, 2026, ['66', '11']);
  reste.groupes = reste.groupes.map((g) => ({ ...g, pluie: g.deps === '66' ? 4000 : 12000 }));
  const r: RapportJamais = { mesure: 'eau', du, au, min: '1959-01-01', max: au, premiere, ...reste, mailles: { x: [1, 2], y: [1, 2], deps: ['66', '11'], ...mailles } };
  const po = bilanJamais(r, new Set(['66']))!;
  assert.deepEqual([po.valeur, po.normale, po.ecart, po.pluie, po.sens, po.rang, po.net, po.depuis], [-120, -80, -40, 40, 'bas', 1, true, null]);
  const p = propositionsEau(r, po, 'dans les Pyrénées-Orientales', false)!.presse;
  assert.equal(simple(p.titre), 'L’eau manque plus que d’habitude dans les Pyrénées-Orientales\nBilan : [−120 mm] au lieu de −80 mm\n40 mm de pluie, 160 mm d’évaporation possible');
  assert.equal(simple(p.sous), 'Du 1er octobre au 19 décembre 2026 : bilan le plus sec depuis 1959');
  const tout = bilanJamais(r, null)!;
  assert.deepEqual([tout.valeur, tout.normale, tout.pluie], [-80, 0, 80]);
  assert.match(simple(propositionsEau(r, { ...po, valeur: 60, pluie: 200, normale: 40, sens: 'haut', rang: 30, net: false }, 'en France', true)!.presse.titre), /^Plus de pluie que d’évaporation\nBilan : \[\+60 mm\] au lieu de \+40 mm\n200 mm de pluie, 140 mm/);
  assert.match(simple(propositionsEau(r, { ...po, valeur: 2, pluie: 200 }, 'en France', true)!.presse.titre), /^Pluie et évaporation à égalité\n/);
  assert.match(propositionsEau(r, { ...po, normale: 85 }, 'en France', true)!.presse.titre, /^Il manque de l’eau\n/);
  assert.match(propositionsEau(r, { ...po, net: false }, 'en France', true)!.presse.titre, /^Plus d’évaporation que de pluie\n/);
  assert.equal(phraseRangJamais({ ...po, rang: 3 }, { ...r, du: '2026-11-01', au: '2026-11-30' }), '3e bilan le plus sec pour un mois de novembre depuis 1959');

  // Le bilan écrit est toujours la pluie écrite moins l'évaporation écrite, malgré les arrondis.
  for (const [pl, bi] of [[440.4, -311.6], [0.5, -0.5], [1200.5, 700.49]]) {
    const t = simple(propositionsEau(r, { ...po, pluie: pl, valeur: bi }, 'en France', true)!.presse.titre).replace(/(\d) (?=\d{3})/g, '$1').replace(/−/g, '-');
    const [, bilan] = t.match(/\[([+-]?\d+) mm\]/)!;
    const [, a, e] = t.match(/(\d+) mm de pluie, (\d+) mm d/)!;
    assert.equal(Number(a) - Number(e), Number(bilan));
  }

  assert.equal(valeurJamais('nombre', r.mailles, 0, r.annees, 'eau'), -120);
  assert.equal(valeurJamais('ecart', r.mailles, 1, r.annees, 'eau'), -120);
  assert.deepEqual([ecrireJamais('nombre', -120, r), ecrireJamais('ecart', 35, r), ecrireJamais('nombre', 0, r)], [['−120', 'mm', ''], ['+35', 'mm', ''], ['0', 'mm', '']]);
  assert.deepEqual([legendeJamais(r, 'nombre')[0], pastilleJamais(r)], ['PLUIE MOINS ÉVAPORATION', ['PLUIE − ÉVAPORATION', '80 JOURS']]);
  assert.match(simple(resumeJamais(po, r)), /^−120 mm au lieu de −80 mm ; 40 mm de pluie, 160 mm d’évaporation possible ; record : jamais un bilan aussi sec/);
  const s = sujetJamais(r, po, 'dans les Pyrénées-Orientales', false)!;
  assert.deepEqual([s.carte, s.rubrique], ['eau', 'Eau']);
  assert.doesNotMatch(s.titre + s.texte, /undefined|NaN|%/);

  const notes = verifierJamais({ rapport: r, bilan: po, titre: p.titre, sous: p.sous, pied: 'Source : Météo-France', saisi: false, maintenant: Date.parse('2026-12-21T12:00:00Z'), bilanPasse: true });
  const [obtenus, points] = [notes.reduce((x, n) => x + n.obtenus, 0), notes.reduce((x, n) => x + n.points, 0)];
  assert.ok(points - obtenus <= 7 && !notes.some((n) => n.bloque), JSON.stringify(notes.filter((n) => n.obtenus < n.points)));

  // Brun quand l'eau manque, bleu quand il en reste.
  for (const vue of ['nombre', 'ecart', 'place', 'depuis'] as const) {
    const pal = paletteJamais('eau', vue);
    const [bas, haut] = vue === 'place' ? [3, 97] : vue === 'depuis' ? [-4, 4] : [-300, 300];
    assert.ok(pal.rvb(bas)[0] > pal.rvb(bas)[2] && pal.rvb(haut)[2] > pal.rvb(haut)[0], vue);
  }
  console.log('✓ pluie moins évaporation');
})();
