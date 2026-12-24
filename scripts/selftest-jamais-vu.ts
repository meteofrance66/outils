// Du jamais vu depuis… (Actu, Studio Presse) : sommes des fichiers, mêmes dates chaque année, dernière année comparable, zone, textes, contrôle, couleurs.
// npx tsx --conditions=react-server scripts/selftest-jamais-vu.ts
import assert from 'node:assert/strict';
import {
  bilanJamais, bornesEntieres, bornesJamais, echelleAge, ecrireJamais, JAMAIS, legendeJamais, motsJamais, nomBilan, pastilleJamais, propositionsBilanPasse, periodeEnClair, PERIODES_ENTIERES, periodeEntiere, phraseDepuis, phraseRangJamais,
  propositionsJamais, resumeJamais, sujetJamais, valeurJamais, verifierJamais, type BilanJamais, type MesureJamais, type RapportJamais,
} from '../src/lib/carte-meteo/jamais-vu';
import { assembler, clesPeriode, valeursPeriode } from '../src/lib/carte-meteo/jamais-vu-sim';
import { comparer } from '../src/lib/carte-meteo/depot-sim';
import { PALETTES_JAMAIS } from '../src/lib/carte-meteo/palettes-affiche';
import { contraste } from '../src/lib/carte-meteo/affiche-controle';
import { HABILLAGES } from '../src/lib/carte-meteo/affiche-style';

const JOUR = 86_400_000;
const simple = (t: string) => t.replace(/\s/g, ' ');

// Entiers rangés octet par octet, négatifs compris.
const entiers = [0, 1, -1, 70_000, -2_147_483_648, 123_456_789];
const brut = new Uint8Array(new Int32Array(entiers).buffer);
assert.deepEqual([...assembler(new Uint8Array(24).map((_, i) => brut[(i % 6) * 4 + Math.floor(i / 6)]))], entiers);

// Fichiers à lire : dernier jour et veille du premier ; février entier, 1er mars, 29 février, 1er janvier, passage du Nouvel An.
assert.deepEqual(clesPeriode('2026-12-01', '2026-12-22'), { fin: '12-22', veille: '11-30', veilleOrdinaire: '11-30', cheval: false });
assert.deepEqual(clesPeriode('2026-01-01', '2026-12-22'), { fin: '12-22', veille: '', veilleOrdinaire: '', cheval: false });
assert.deepEqual(clesPeriode('2026-02-01', '2026-02-28'), { fin: '02-29', veille: '01-31', veilleOrdinaire: '01-31', cheval: false });
assert.deepEqual(clesPeriode('2026-02-10', '2026-02-28').fin, '02-28');
assert.deepEqual(clesPeriode('2026-03-01', '2026-03-31').veille, '02-29');
assert.deepEqual(clesPeriode('2024-02-29', '2024-03-05'), { fin: '03-05', veille: '02-28', veilleOrdinaire: '02-27', cheval: false });
assert.deepEqual(clesPeriode('2025-12-01', '2026-02-28'), { fin: '02-29', veille: '11-30', veilleOrdinaire: '11-30', cheval: true });

/** Valeur inventée d'un jour ; données du 1er août 1958 au 10 juin 2028. */
const valeur = (t: number, i: number) => ((Math.round(t / JOUR) * 37 + i * 11) % 83) - 20;
const [DEBUT, FIN, N] = [Date.UTC(1958, 7, 1), Date.UTC(2028, 5, 10), 3];
const bissextile = (a: number) => new Date(Date.UTC(a, 1, 29)).getUTCMonth() === 1;
const lire = async (cle: string) => {
  const lignes: number[] = [];
  for (let a = 1958; ; a++) {
    const t = Date.UTC(a, Number(cle.slice(0, 2)) - 1, cle === '02-29' && !bissextile(a) ? 28 : Number(cle.slice(3)));
    if (t > FIN) break;
    for (let i = 0; i < N; i++) {
      let s = 0;
      for (let d = Math.max(DEBUT, Date.UTC(a, 0, 1)); d <= t; d += JOUR) s += valeur(d, i);
      lignes.push(t < DEBUT ? -2_147_483_648 : s);
    }
  }
  return new Int32Array(lignes);
};
/** Même calcul, jour par jour : `decale` rend les bornes de l'année `a`. */
const direct = (a: number, du: string, au: string, i: number) => {
  const annee = Number(au.slice(0, 4));
  const borne = (iso: string) => {
    const y = a + Number(iso.slice(0, 4)) - annee;
    return Date.UTC(y, Number(iso.slice(5, 7)) - 1, iso.endsWith('-02-29') && !bissextile(y) ? 28 : Number(iso.slice(8)));
  };
  // Mois entier finissant en février : tout le mois, chaque année.
  const fin = au.slice(5) === '02-28' && du.endsWith('-01') ? Date.UTC(a, 2, 0) : borne(au);
  let [s, n] = [0, 0];
  for (let d = borne(du); d <= fin; d += JOUR) [s, n] = [s + valeur(d, i), n + 1];
  return { s, n };
};
(async () => {
  for (const [du, au, premiere] of [
    ['2026-12-01', '2026-12-22', 1959], ['2026-01-01', '2026-12-22', 1959], ['2026-02-01', '2026-02-28', 1959], ['2024-02-01', '2024-02-29', 1959], ['2024-02-29', '2024-03-15', 1959], ['2023-03-01', '2023-03-01', 1959],
    ['2025-12-24', '2026-12-22', 1959], ['2025-03-11', '2026-03-10', 1960], ['2025-12-01', '2026-02-28', 1959], ['2027-07-31', '2028-06-10', 1960], ['2028-02-29', '2028-02-29', 1959],
  ] as const) {
    for (const mesure of ['pluie', 'moy'] as MesureJamais[]) {
      const r = await valeursPeriode(mesure, du, au, 1958, N, lire);
      assert.equal(r.premiere, premiere, `${du} ${au}`);
      const annees = r.v.length / N;
      const derniere = premiere + annees - 1;
      // La période existe jusqu'à la dernière année où elle est terminée.
      assert.equal(derniere, Date.UTC(2028, Number(au.slice(5, 7)) - 1, Number(au.slice(8))) <= FIN ? 2028 : 2027, `${du} ${au}`);
      for (let a = premiere; a <= derniere; a++) for (let i = 0; i < N; i++) {
        const { s, n } = direct(a, du, au, i);
        const attendu = mesure === 'pluie' ? s * 10 : (s / n) * 100;
        assert.ok(Math.abs(r.v[(a - premiere) * N + i] - attendu) < 1e-6, `${mesure} ${du} ${au} ${a} : ${r.v[(a - premiere) * N + i]} au lieu de ${attendu}`);
      }
    }
  }

  // Dernière année au moins aussi basse ou aussi haute, du côté de la normale ; record s'il n'y en a pas.
  const ans = 68;
  const v = new Float64Array(4 * ans);
  for (let a = 0; a < ans; a++) v.set([500 + a, a === 56 ? 100 : 500, a === 66 ? 900 : 500, 500 - a], a * 4);
  v.set([600, 100, 700, 0], 67 * 4);
  const c = comparer(v, 4, 1959, 2026, ['66', '66 11', '11', '75']);
  assert.deepEqual(c.mailles.age, [JAMAIS, -11, 1, -JAMAIS]);
  assert.deepEqual([c.mailles.bas, c.mailles.hauts], [[67, 1, 66, 0], [0, 67, 1, 67]]);
  // Une année passée ne regarde que celles d'avant ; son rang compte aussi les suivantes.
  assert.deepEqual(comparer(v, 4, 1959, 2015, ['66', '66 11', '11', '75']).mailles.age.slice(0, 2), [JAMAIS, -JAMAIS]);

  // Échelle des couleurs : chaque nombre d'années se relit dans la bulle, des deux côtés.
  const r0 = { mesure: 'pluie' as const, du: '2026-12-01', au: '2026-12-22', annees: 68 };
  for (let age = 1; age < 100; age++) for (const s of [-1, 1]) assert.deepEqual(ecrireJamais('depuis', echelleAge(age * s), r0), [String(2026 - age), '', 'depuis']);
  assert.deepEqual([ecrireJamais('depuis', echelleAge(-JAMAIS), r0), ecrireJamais('depuis', echelleAge(JAMAIS), r0)], [['record', 'sec', ''], ['record', 'arrosé', '']]);
  assert.deepEqual([5, 10, 20, 30, 7.5].map(echelleAge), [1, 2, 3, 4, 1.5]);
  const m = { x: [0, 80, 160, 240], y: [0, 0, 0, 0], deps: ['66', '66 11', '11', '75'], ...c.mailles };
  assert.deepEqual([0, 1, 2, 3].map((i) => ecrireJamais('place', valeurJamais('place', m, i, 68, 'pluie')!, r0).join(' ').trim()), ['record arrosé', '2e plus sec', '2e plus arrosé', 'record sec']);
  assert.equal(ecrireJamais('place', 50, r0)[0], 'habituel');

  // Périodes : mois en cours, mois précédent en début de mois, un an au plus, premières données.
  const bornes = (d: string, max = '2026-12-22') => Object.values(bornesJamais(d, '1959-01-01', max)).join(' ');
  assert.deepEqual([bornes('auto'), bornes('auto', '2027-01-09'), bornes('auto', '2027-01-10')], ['2026-12-01 2026-12-22', '2026-12-01 2026-12-31', '2027-01-01 2027-01-10']);
  assert.deepEqual([bornes('annee-auto'), bornes('annee-auto', '2027-02-28'), bornes('annee-auto', '2027-03-01')], ['2026-01-01 2026-12-22', '2026-01-01 2026-12-31', '2027-01-01 2027-03-01']);
  assert.deepEqual([bornes('365j'), bornes('annee'), bornes('2020-01-01_2026-12-22'), bornes('1950-01-01_1959-01-31'), bornes('2003-08-01_2003-08-31')], ['2025-12-23 2026-12-22', '2026-01-01 2026-12-22', '2025-12-22 2026-12-22', '1959-01-01 1959-01-31', '2003-08-01 2003-08-31']);
  for (const { id } of PERIODES_ENTIERES) for (const a of [1960, 2003, 2024, 2026]) assert.equal(periodeEntiere(bornesEntieres(id, a))?.id, id);
  assert.deepEqual([bornesEntieres('12-02', 2024), bornesEntieres('01-12', 2025)], [{ du: '2023-12-01', au: '2024-02-29' }, { du: '2025-01-01', au: '2025-12-31' }]);
  assert.deepEqual([['2026-11-01', '2026-11-30'], ['2025-12-01', '2026-02-28'], ['2025-01-01', '2025-12-31'], ['2026-12-01', '2026-12-22'], ['2026-12-22', '2026-12-22']].map(([du, au]) => periodeEnClair({ du, au })), ['Novembre 2026', 'Hiver 2025-2026', 'Année 2025', 'Du 1er au 22 décembre 2026', 'Le 22 décembre 2026']);

  // Dernier mois entier : le mois en cours dès que son dernier jour est connu.
  assert.deepEqual([bornes('mois-entier'), bornes('mois-entier', '2026-12-31'), bornes('mois-entier', '2027-01-01'), bornes('mois-entier', '2024-02-29')], ['2026-11-01 2026-11-30', '2026-12-01 2026-12-31', '2026-12-01 2026-12-31', '2024-02-01 2024-02-29']);
  // Écart à la normale : % pour la pluie (rien si la normale est trop petite), dixièmes de degré pour la température.
  const e1 = { ...m, valeur: [5000, 100, 22_480, 0], normale: [10_000, 150, 18_710, 0] };
  assert.deepEqual([valeurJamais('ecart', e1, 0, 68, 'pluie'), valeurJamais('ecart', e1, 1, 68, 'pluie'), valeurJamais('ecart', e1, 2, 68, 'moy')], [-50, null, 3.8]);
  assert.deepEqual([ecrireJamais('ecart', -50, r0), ecrireJamais('ecart', 3.8, { ...r0, mesure: 'moy' })].map((x) => simple(x.join(' ')).trim()), ['−50 %', '+3,8 °C']);
  assert.deepEqual([['2003-08-01', '2003-08-31'], ['2003-04-01', '2003-04-30'], ['1976-01-01', '1976-12-31'], ['1962-12-01', '1963-02-28'], ['2020-03-01', '2020-05-31'], ['2026-01-01', '2026-12-22']].map(([du, au]) => nomBilan({ du, au })),
    ['Bilan d’août 2003', 'Bilan d’avril 2003', 'Bilan de l’année 1976', 'Bilan de l’hiver 1962-1963', 'Bilan du printemps 2020', 'Bilan du 1er janvier au 22 décembre 2026']);

  // Mots de la saison.
  const mots = (mesure: MesureJamais, du: string, au: string) => { const x = motsJamais({ mesure, du, au }); return `${x.bas[0]} ${x.haut[0]}`; };
  assert.deepEqual([mots('pluie', '2026-07-01', '2026-07-31'), mots('moy', '2026-07-01', '2026-07-31'), mots('moy', '2026-12-01', '2026-12-22'), mots('moy', '2026-01-01', '2026-12-22'), mots('mini', '2025-12-01', '2026-02-28')], ['sec arrosé', 'frais chaud', 'froid doux', 'froid chaud', 'froid doux']);

  // Zone : moyenne des mailles qui touchent le département, dernière année comparable, rang, part du territoire.
  const rapport = (x: Partial<RapportJamais> = {}): RapportJamais => ({ mesure: 'pluie', du: '2026-12-01', au: '2026-12-22', min: '1959-01-01', max: '2026-12-22', premiere: 1959, annees: 68, rang: 67, mailles: m, groupes: c.groupes, ...x });
  assert.equal(bilanJamais(rapport(), new Set(['13'])), null);
  const b75 = bilanJamais(rapport(), new Set(['75']))!;
  assert.deepEqual([b75.valeur, b75.sens, b75.rang, b75.depuis, b75.records, b75.rares], [0, 'bas', 1, null, 100, 100]);
  // Aude : les mailles « 66 11 » (100, une seule autre année aussi basse) et « 11 » (700, une seule autre année aussi haute).
  const b11 = bilanJamais(rapport(), new Set(['11']))!;
  assert.deepEqual([b11.valeur, b11.sens, b11.depuis, b11.rang, b11.cote, b11.rares], [4, 'bas', 2015, 2, 'bas', 50]);

  // Titres.
  const bilan = (x: Partial<BilanJamais> = {}): BilanJamais => ({ valeur: 29.5, normale: 56.3, ecart: -48, net: true, sens: 'bas', rang: 8, depuis: 2015, cote: 'bas', rares: 62, records: 2, extremes: 40, ...x });
  const t = (r: RapportJamais, b: BilanJamais, lieu = 'sur les Pyrénées-Orientales', vue: 'depuis' | 'place' = 'depuis') => propositionsJamais(r, vue, b, lieu, false)!.observees;
  const po = t(rapport(), bilan());
  assert.equal(po.titre, 'Jamais aussi sec à ces dates depuis 2015 dans les Pyrénées-Orientales\nEn moyenne : [29,5 mm] au lieu de 56,3 mm (−48 %)\n[62 %] du territoire : jamais aussi sec depuis 10 ans');
  assert.equal(po.sous, 'Du 1er au 22 décembre 2026 : 8e année la plus sèche à ces dates depuis 1959');
  const novembre = rapport({ du: '2026-11-01', au: '2026-11-30' });
  const tn = t(novembre, bilan({ rang: 3, records: 12 }), 'en France');
  assert.equal(tn.titre, 'Novembre le plus sec depuis 2015\nEn moyenne : [29,5 mm] au lieu de 56,3 mm (−48 %)\n[12 %] du territoire : record de manque de pluie');
  assert.equal(tn.sous, 'Novembre 2026 : 3e mois de novembre le plus sec depuis 1959');
  assert.equal(t(novembre, bilan({ rang: 40, depuis: 2025, rares: 1, records: 0 })).titre, 'Moins de pluie que la normale dans les Pyrénées-Orientales\nEn moyenne : [29,5 mm] au lieu de 56,3 mm (−48 %)');
  assert.equal(t(novembre, bilan({ rang: 40, depuis: 2025 })).sous, 'Novembre 2026, comparé à tous les mois de novembre depuis 1959');
  const chaleur = bilan({ valeur: 24.31, normale: 21.96, ecart: 2.35, sens: 'haut', cote: 'haut', rang: 2, depuis: 2003, records: 0 });
  const aout = { du: '2026-08-01', au: '2026-08-31' };
  assert.equal(t(rapport({ mesure: 'moy', ...aout }), chaleur, 'en Occitanie').titre, 'Août le plus chaud depuis 2003 en Occitanie\nEn moyenne : [24,3°C] au lieu de 22,0°C (+2,4°C)\n[62 %] du territoire : jamais aussi chaud depuis 10 ans');
  assert.equal(phraseRangJamais(chaleur, rapport({ mesure: 'moy', ...aout })), '2e mois d’août le plus chaud depuis 1959');
  assert.equal(phraseDepuis(chaleur, rapport({ mesure: 'maxi', ...aout })), 'après-midi d’août les plus chauds depuis 2003');
  assert.equal(phraseDepuis(chaleur, rapport({ mesure: 'mini' })), 'nuits jamais aussi douces à ces dates depuis 2003');
  assert.equal(phraseDepuis(chaleur, rapport({ mesure: 'mini', du: '2026-01-01', au: '2026-12-31' })), 'nuits jamais aussi chaudes sur un an depuis 2003');
  assert.equal(phraseRangJamais(chaleur, rapport({ mesure: 'mini', ...aout })), '2es nuits d’août les plus chaudes depuis 1959');
  assert.equal(phraseRangJamais({ ...chaleur, rang: 1 }, rapport({ mesure: 'mini' })), 'nuits les plus douces à ces dates depuis 1959');
  // Les premières années de la série : trop peu d'années avant elles.
  const ancien = t(rapport({ mesure: 'moy', du: '1963-01-01', au: '1963-01-31', rang: 4 }), { ...chaleur, sens: 'bas', cote: 'bas', depuis: null, rang: 3, records: 100 }, 'en France');
  assert.equal(ancien.titre, 'Températures au-dessous de la normale\nEn moyenne : [24,3°C] au lieu de 22,0°C (+2,4°C)');
  assert.equal(phraseDepuis(bilan({ depuis: null, rang: 3 }), rapport({ du: '2003-08-10', au: '2003-08-20', rang: 44 })), 'jamais aussi sec à ces dates auparavant');
  // Rare, mais une année récente l'a fait aussi ; record ; année entière.
  assert.equal(phraseDepuis({ ...chaleur, depuis: 2025 }, rapport({ mesure: 'moy' })), 'très doux, comme en 2025');
  assert.equal(t(rapport({ mesure: 'mini' }), { ...chaleur, depuis: 2025 }, 'en Occitanie').titre.split('\n')[0], 'Nuits très douces en Occitanie, comme en 2025');
  assert.equal(phraseDepuis({ ...chaleur, depuis: 2025, rang: 30 }, rapport({ mesure: 'moy' })), '');
  assert.equal(phraseDepuis(bilan({ depuis: null, rang: 1 }), rapport()), 'record : jamais aussi sec à ces dates');
  assert.equal(phraseDepuis(bilan({ depuis: null, rang: 1 }), novembre), 'record : novembre le plus sec');
  assert.equal(t(novembre, bilan({ depuis: null, rang: 1 })).sous, 'Novembre 2026, comparé à tous les mois de novembre depuis 1959');
  // Août 2003, battu depuis : plus un record.
  const passe = t(rapport({ mesure: 'moy', du: '2003-08-01', au: '2003-08-31', rang: 44 }), { ...chaleur, depuis: null, rang: 2, records: 40 }, 'en France');
  assert.equal(passe.titre, 'Août jamais aussi chaud auparavant\nEn moyenne : [24,3°C] au lieu de 22,0°C (+2,4°C)\n[40 %] du territoire : jamais aussi chaud auparavant');
  assert.equal(passe.sous, 'Août 2003 : 2e mois d’août le plus chaud depuis 1959');
  assert.equal(phraseDepuis({ ...chaleur, depuis: 2020 }, rapport({ mesure: 'moy', du: '2026-01-01', au: '2026-12-31' })), 'année la plus chaude depuis 2020');
  assert.equal(phraseDepuis(bilan({ net: false }), rapport()), '');
  assert.equal(t(rapport({ mesure: 'moy', du: '2025-12-01', au: '2026-02-28' }), { ...chaleur, rang: 30, depuis: 2025 }).sous, 'Hiver 2025-2026, comparé à tous les hivers depuis 1959');
  assert.deepEqual([pastilleJamais(rapport()), pastilleJamais(novembre)], [['PLUIE', '22 JOURS'], ['PLUIE', 'NOVEMBRE 2026']]);
  assert.deepEqual(legendeJamais(rapport({ mesure: 'moy' }), 'place'), ['DU PLUS FROID AU PLUS DOUX', '1/10 : 1 an sur 10']);

  // Bilan d'un mois ou d'une année : température et pluie, puis leur rang ; le contrôle est complet dans tous les cas.
  const aout2003 = { du: '2003-08-01', au: '2003-08-31', rang: 44 };
  const bp = (rx: RapportJamais, b: BilanJamais, autre: { r: RapportJamais; b: BilanJamais } | null, lieu = 'en France') => propositionsBilanPasse(rx, b, autre, lieu, false)!.observees;
  const pluie2003 = { r: rapport(aout2003), b: bilan({ valeur: 45.8, normale: 69.5, ecart: -34, rang: 11 }) };
  const b2003 = bp(rapport({ mesure: 'moy', ...aout2003 }), { ...chaleur, valeur: 22.5, normale: 18.7, ecart: 3.8, rang: 1 }, pluie2003);
  assert.equal(simple(b2003.titre), 'Bilan d’août 2003 Température : 22,5°C, [+3,8°C] par rapport à la normale Pluie : 45,8 mm, [−34 %] par rapport à la normale');
  assert.equal(b2003.sous, 'Mois d’août le plus chaud et 11e mois d’août le plus sec depuis 1959');
  assert.equal(propositionsBilanPasse(rapport(), null, null, 'en France', true), null);
  const complet = { ...m, x: Array(9892).fill(0) };
  for (const mesure of ['pluie', 'moy', 'maxi', 'mini'] as MesureJamais[]) for (const [du, au, rang] of [['1959-01-01', '1959-01-31', 0], ['2003-08-01', '2003-08-31', 44], ['1976-01-01', '1976-12-31', 17], ['1962-12-01', '1963-02-28', 14], ['2026-01-01', '2026-12-22', 67]] as const) for (const place1 of [1, 9, 40]) for (const place2 of [2, 40]) {
    const de = (x: MesureJamais, place: number) => ({ r: rapport({ mesure: x, du, au, rang, mailles: complet }), b: bilan({ valeur: x === 'pluie' ? 1234 : -10.4, normale: 1300, ecart: x === 'pluie' ? 123 : -10.4, sens: x === 'pluie' ? 'haut' : 'bas', rang: place }) });
    const [a, z] = [de(mesure, place1), de(mesure === 'pluie' ? 'moy' : 'pluie', place2)];
    const p = bp(a.r, a.b, z, 'sur les Pyrénées-Orientales');
    for (const l of p.titre.split('\n')) assert.ok(l.length <= 74, `${l.length} : ${l}`);
    assert.ok(!/demain|undefined|null|NaN/i.test(`${p.titre}${p.sous}`), p.sous);
    const k = verifierJamais({ rapport: a.r, bilanPasse: true, bilan: a.b, titre: p.titre, sous: p.sous, pied: 'Source : Météo-France', saisi: false, maintenant: Date.parse('2026-12-24T10:00:00Z') });
    assert.deepEqual(k.filter((x) => x.obtenus < x.points).map((x) => `${x.libelle} : ${p.titre} / ${p.sous}`), []);
  }

  // Toutes les combinaisons : lignes de détail de 58 caractères au plus (une ligne en 9:16), trois lignes au plus, jamais « demain », contrôle complet.
  const grand = { ...m, x: Array(9892).fill(0) };
  let n = 0;
  for (const mesure of ['pluie', 'moy', 'maxi', 'mini'] as MesureJamais[]) for (const [du, au] of [['2026-12-01', '2026-12-22'], ['2026-07-22', '2026-07-22'], ['2026-08-01', '2026-08-31'], ['2026-11-01', '2026-11-30'], ['2025-12-01', '2026-02-28'], ['2026-06-01', '2026-08-31'], ['2025-01-01', '2025-12-31']]) {
    for (const sens of ['bas', 'haut'] as const) for (const [rang, depuis] of [[1, null], [2, 1976], [4, 2025], [30, 2025], [30, 2012]] as const) for (const [records, rares] of [[100, 100], [0, 100], [0, 0]]) for (const vue of ['depuis', 'place'] as const) for (const net of [true, false]) {
      const annee = Number(au.slice(0, 4));
      const b = bilan({ valeur: mesure === 'pluie' ? 1234 : -10.4, normale: mesure === 'pluie' ? 2345.6 : -12.8, ecart: mesure === 'pluie' ? -100 : 12.4, sens, cote: sens, rang, depuis: depuis === 2025 ? annee - 1 : depuis, records, rares, extremes: rares, net });
      const r = rapport({ mesure, du, au, mailles: grand });
      const p = propositionsJamais(r, vue, b, 'en Provence-Alpes-Côte d’Azur', true)!.observees;
      const lignes = p.titre.split('\n');
      for (const l of lignes.slice(1)) assert.ok(l.length <= 60, `${l.length} : ${l}`);
      assert.ok(lignes.length <= 3 && lignes[0].length <= 92 && !/demain|undefined|null|NaN/i.test(`${p.titre}${p.sous}${resumeJamais(b, r)}`), p.titre);
      const controle = (titre: string, saisi = false) => verifierJamais({ rapport: r, bilan: b, titre, sous: p.sous, pied: 'Source : Météo-France', saisi, maintenant: Date.parse('2026-12-24T10:00:00Z') });
      const k = controle(p.titre);
      assert.deepEqual(k.filter((x) => x.obtenus < x.points).map((x) => `${x.libelle} : ${p.titre} / ${p.sous}`), []);
      assert.deepEqual(['meteo', 'editorial'].map((c) => k.filter((x) => x.categorie === c).reduce((s, x) => s + x.points, 0)), [30, 15]);
      // Une valeur absente ou une autre année dans le titre : bloqué, sauf titre écrit à la main.
      for (const faux of ['Du temps sec', `${p.titre} depuis 1985`]) assert.ok(controle(faux).some((x) => x.bloque) && !controle(faux, true).some((x) => x.bloque));
      n++;
    }
  }
  assert.ok(n > 1000);

  // Sujet du Studio Presse : rare ou pas vu depuis 10 ans, jamais autrement.
  const s = sujetJamais(rapport(), bilan(), 'sur les Pyrénées-Orientales', false)!;
  assert.equal(simple(s.titre), 'Pluie : jamais aussi sec à ces dates depuis 2015 dans les Pyrénées-Orientales');
  assert.equal(simple(s.texte), 'Du 1er au 22 décembre 2026 : 29,5 mm au lieu de 56,3 mm (−48 %) en moyenne. 8e année la plus sèche à ces dates depuis 1959. 62 % du territoire : jamais aussi sec depuis 10 ans.');
  assert.equal(s.carte, 'jamais-pluie');
  assert.equal(sujetJamais(rapport(), bilan({ depuis: 2020, rang: 20 }), 'en France', true), null);
  const an = sujetJamais(rapport({ mesure: 'moy', du: '2026-01-01' }), { ...chaleur, depuis: null, rang: 1, records: 99 }, 'en France', true)!;
  assert.deepEqual([simple(an.titre), an.id, an.carte], ['Record de chaleur : jamais aussi chaud à ces dates en France', 'jamais-temperature-annee', 'jamais-temperature-annee']);
  assert.ok(sujetJamais(rapport(), bilan({ depuis: null, rang: 1 }), 'en France', true)!.note > s.note);
  assert.equal(sujetJamais(rapport({ mesure: 'moy' }), { ...chaleur, depuis: 2025, rang: 3 }, 'en France', true)!.carte, 'jamais-temperature');

  // Couleurs : 11 classes différentes, texte lisible sur chacune, aux bonnes limites ; repères symétriques, tous affichés.
  const encre = [1, 3, 5].map((i) => parseInt(HABILLAGES.journal.encreSurClair.slice(i, i + 2), 16));
  for (const grandeur of ['pluie', 'temperature'] as const) {
    const pal = PALETTES_JAMAIS[grandeur].depuis;
    const essais = [-JAMAIS, -30, -20, -10, -5, -4, 5, 10, 20, 30, JAMAIS];
    const table = pal.table();
    assert.equal(new Set(essais.map((a) => pal.rvb(echelleAge(a)).join())).size, 11);
    for (const a of [...essais, -29, -19, -9, 1, 4, 9, 19, 29, 67]) {
      const c = pal.rvb(echelleAge(a));
      assert.ok(Math.max(contraste([255, 255, 255], c), contraste(encre, c)) >= 4.5, `contraste ${grandeur} ${a}`);
      const k = Math.round((echelleAge(a) - pal.tableMin) / pal.tablePas) * 3;
      if (Number.isInteger(echelleAge(a))) assert.deepEqual([...table.slice(k, k + 3)], c, `table ${grandeur} ${a}`);
    }
    assert.deepEqual([pal.rvb(echelleAge(-29)), pal.rvb(echelleAge(19))], [pal.rvb(echelleAge(-20)), pal.rvb(echelleAge(10))]);
    assert.deepEqual(pal.reperes.map((x) => x.texte ?? x.t), ['record', 30, 20, 10, 5, 5, 10, 20, 30, 'record']);
    pal.reperes.forEach((x, i) => assert.ok(Math.abs(x.pos + pal.reperes[9 - i].pos - 1) < 1e-9));
    const ecarts = grandeur === 'pluie' ? [-90, -40, -20, 0, 15, 40, 80, 150] : [-8, -5, -3, -1.5, -0.7, 0, 0.7, 1.5, 3, 5, 8];
    assert.equal(new Set(ecarts.map((x) => PALETTES_JAMAIS[grandeur].ecart.rvb(x).join())).size, ecarts.length);
    // Température : dégradé continu, il passe par des rouges et des bleus moyens ; les chiffres des bulles sont gros et gras (3 suffit).
    for (const x of ecarts) assert.ok(Math.max(contraste([255, 255, 255], PALETTES_JAMAIS[grandeur].ecart.rvb(x)), contraste(encre, PALETTES_JAMAIS[grandeur].ecart.rvb(x))) >= (grandeur === 'pluie' ? 4.5 : 3), `contraste écart ${grandeur} ${x}`);
    assert.equal(PALETTES_JAMAIS[grandeur].place.reperes.length, 9);
    for (const p of [0.7, 3, 8, 15, 50, 85, 92, 97, 99.3]) assert.ok(Math.max(contraste([255, 255, 255], PALETTES_JAMAIS[grandeur].place.rvb(p)), contraste(encre, PALETTES_JAMAIS[grandeur].place.rvb(p))) >= 4.5, `contraste place ${grandeur} ${p}`);
  }
  console.log('✓ du jamais vu depuis…');
})();
