// Jours de gel (Actu, Studio Presse) : comptage, périodes, écart, textes, contrôle, couleurs.
// npx tsx --conditions=react-server scripts/selftest-jours-gel.ts
import assert from 'node:assert/strict';
import { bilanJamais, bornesJamais, decalerPeriode, ecrireJamais, legendeJamais, pastilleJamais, propositionsJoursGel, resumeJamais, sujetJamais, valeurJamais, verifierJamais, type BilanJamais, type RapportJamais } from '../src/lib/carte-meteo/jamais-vu';
import { valeursPeriode } from '../src/lib/carte-meteo/jamais-vu-sim';
import { comparer } from '../src/lib/carte-meteo/depot-sim';
import { paletteJamais } from '../src/lib/carte-meteo/palettes-affiche';
import { contraste } from '../src/lib/carte-meteo/affiche-controle';
import { HABILLAGES } from '../src/lib/carte-meteo/affiche-style';

const simple = (t: string) => t.replace(/[\u00a0\u202f]/g, ' ');
const N = 2;
// Une maille gèle un jour sur trois, l'autre jamais ; données du 1er août 1958 au 22 décembre 2026.
const [DEBUT, FIN, JOUR] = [Date.UTC(1958, 7, 1), Date.UTC(2026, 11, 22), 86_400_000];
const gele = (t: number) => (Math.round(t / JOUR) % 3 === 0 ? 1 : 0);
const lire = async (cle: string) => {
  const v: number[] = [];
  for (let a = 1958; a <= 2026; a++) {
    const b = a % 4 === 0;
    const t = Date.UTC(a, Number(cle.slice(0, 2)) - 1, cle === '02-29' && !b ? 28 : Number(cle.slice(3)));
    if (t > FIN) break;
    let s = 0;
    for (let d = Math.max(DEBUT, Date.UTC(a, 0, 1)); d <= t; d += JOUR) s += gele(d);
    v.push(t < DEBUT ? -2_147_483_648 : s, t < DEBUT ? -2_147_483_648 : 0);
  }
  return new Int32Array(v);
};

(async () => {
  // Saison froide à cheval sur le Nouvel An : le compte exact des jours, en centièmes.
  const { premiere, v } = await valeursPeriode('gel', '2025-10-01', '2026-05-31', 1958, N, lire);
  assert.equal(premiere, 1959);
  for (const a of [1959, 1960, 1961, 2000, 2026]) {
    let n = 0;
    for (let d = Date.UTC(a - 1, 9, 1); d <= Date.UTC(a, 4, 31); d += JOUR) n += gele(d);
    assert.deepEqual([...v.slice((a - 1959) * N, (a - 1958) * N)], [n * 100, 0]);
  }

  const bornes = (max: string) => Object.values(bornesJamais('saison-gel', '1959-01-01', max)).join(' ');
  assert.deepEqual(['2026-12-22', '2027-02-10', '2027-05-31', '2027-06-01', '2027-10-20', '2027-11-01'].map(bornes), ['2026-10-01 2026-12-22', '2026-10-01 2027-02-10', '2026-10-01 2027-05-31', '2026-10-01 2027-05-31', '2026-10-01 2027-05-31', '2027-10-01 2027-11-01']);
  assert.deepEqual([decalerPeriode({ du: '2026-10-01', au: '2026-12-22' }, -1), decalerPeriode({ du: '2024-02-01', au: '2024-02-29' }, -1), decalerPeriode({ du: '2023-10-01', au: '2024-02-29' }, -1), decalerPeriode({ du: '2025-12-01', au: '2026-02-28' }, -2)],
    [{ du: '2025-10-01', au: '2025-12-22' }, { du: '2023-02-01', au: '2023-02-28' }, { du: '2022-10-01', au: '2023-02-28' }, { du: '2023-12-01', au: '2024-02-29' }]);

  const c = comparer(v, N, premiere, 2026, ['66', '11']);
  const m = { x: [0, 80], y: [0, 0], deps: ['66', '11'], ...c.mailles };
  const rapport = (x: Partial<RapportJamais> = {}): RapportJamais => ({ mesure: 'gel', du: '2026-10-01', au: '2026-12-22', min: '1959-01-01', max: '2026-12-22', premiere: 1959, annees: 68, rang: 67, mailles: m, groupes: c.groupes, ...x });
  const b66 = bilanJamais(rapport(), new Set(['66']))!;
  assert.ok(Math.abs(b66.valeur - 81) < 1.1 && Math.abs(b66.normale - 81) < 1 && !b66.net);
  assert.equal(bilanJamais(rapport(), new Set(['11']))!.valeur, 0);
  const e = { ...m, valeur: [1200, 0], normale: [1960, 30] };
  assert.deepEqual([valeurJamais('nombre', e, 0, 68, 'gel'), valeurJamais('ecart', e, 0, 68, 'gel'), valeurJamais('ecart', e, 1, 68, 'gel')], [12, -8, 0]);
  assert.deepEqual([ecrireJamais('nombre', 12, rapport()), ecrireJamais('ecart', -8, rapport()), ecrireJamais('ecart', 0, rapport())].map((x) => x.join(' ').trim()), ['12 j', '−8 j', '0 j']);
  assert.deepEqual(legendeJamais(rapport(), 'nombre'), ['NOMBRE DE JOURS DE GEL', '0°C ou moins']);
  assert.deepEqual(pastilleJamais(rapport()), ['JOURS DE GEL', 'DU 01/10 AU 22/12']);

  const bilan = (x: Partial<BilanJamais> = {}): BilanJamais => ({ valeur: 9.3, normale: 14.2, ecart: -4.9, net: true, sens: 'bas', rang: 8, depuis: 2022, cote: 'bas', rares: 0, records: 0, extremes: 0, ...x });
  const titres = (r: RapportJamais, b: BilanJamais, lieu = 'sur les Pyrénées-Orientales') => propositionsJoursGel(r, b, lieu, false)!.observees;
  const t = titres(rapport(), bilan());
  assert.equal(t.titre, 'Moins de gel que la normale dans les Pyrénées-Orientales\nEn moyenne : [9,3 jours] au lieu de 14,2 jours (−4,9)');
  assert.equal(t.sous, 'Du 1er octobre au 22 décembre 2026 : 8e année avec le moins de gel à ces dates depuis 1959');
  assert.equal(titres(rapport(), bilan({ depuis: 2006 })).titre.split('\n')[0], 'Jamais aussi peu de gel depuis 2006 dans les Pyrénées-Orientales');
  assert.equal(propositionsJoursGel(rapport(), null, 'en France', true), null);

  // Toutes les combinaisons : lignes courtes, contrôle complet.
  const grand = { ...m, x: Array(9892).fill(0) };
  let nb = 0;
  for (const [du, au] of [['2026-10-01', '2026-12-22'], ['2025-10-01', '2026-05-31'], ['2026-11-01', '2026-11-30'], ['2025-12-01', '2026-02-28'], ['2026-03-01', '2026-05-31'], ['2025-01-01', '2025-12-31'], ['2026-07-01', '2026-07-31'], ['2026-12-05', '2026-12-05']])
    for (const sens of ['bas', 'haut'] as const) for (const [rang, depuis] of [[1, null], [2, 1976], [4, 2024], [30, 2024], [30, 2012], [3, null]] as const) for (const net of [true, false]) for (const valeur of [0, 1, 1.4, 123.4]) for (const an of [5, 67]) {
      const r = rapport({ du, au, mailles: grand, rang: an });
      const b = bilan({ valeur, normale: 110.2, ecart: valeur - 110.2, sens, rang, depuis, net });
      const p = titres(r, b, 'en Provence-Alpes-Côte d’Azur');
      const lignes = p.titre.split('\n');
      assert.ok(lignes.length === 2 && lignes[0].length <= 100 && lignes.slice(1).every((l) => l.length <= 64), p.titre);
      assert.ok(!/demain|undefined|null|NaN/i.test(`${p.titre}${p.sous}${resumeJamais(b, r)}`), p.titre);
      const k = verifierJamais({ rapport: r, bilanPasse: true, bilan: b, titre: p.titre, sous: p.sous, pied: 'Source : Météo-France', saisi: false, maintenant: Date.parse('2026-12-24T10:00:00Z') });
      assert.deepEqual(k.filter((x) => x.obtenus < x.points).map((x) => `${x.libelle} (${x.detail}) : ${p.titre} / ${p.sous}`), []);
      nb++;
    }
  assert.ok(nb > 700);

  const s = sujetJamais(rapport(), bilan({ depuis: 2006, rang: 3 }), 'sur les Pyrénées-Orientales', false)!;
  assert.deepEqual([s.carte, simple(s.titre), simple(s.texte)], ['jours-gel', 'Jamais aussi peu de gel depuis 2006 dans les Pyrénées-Orientales', 'Du 1er octobre au 22 décembre 2026 : 9,3 jours au lieu de 14,2 jours (−4,9) de gel en moyenne. 3e année avec le moins de gel à ces dates depuis 1959.']);
  assert.equal(sujetJamais(rapport(), bilan({ rang: 20 }), 'en France', true), null);

  // Chiffres des bulles gros et gras : un contraste de 3 suffit.
  const encre = [1, 3, 5].map((i) => parseInt(HABILLAGES.journal.encreSurClair.slice(i, i + 2), 16));
  for (const [vue, valeurs] of [['nombre', [0, 1, 3, 7, 12, 20, 25, 30, 40, 60, 100, 250]], ['ecart', [-50, -15, -7, -3, 0, 3, 7, 15, 50]]] as const) for (const x of valeurs) {
    const fond = paletteJamais('gel', vue).rvb(x);
    assert.ok(Math.max(contraste([255, 255, 255], fond), contraste(encre, fond)) >= 3, `contraste ${vue} ${x}`);
  }
  console.log('✓ jours de gel');
})();
