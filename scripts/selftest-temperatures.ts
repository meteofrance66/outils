import assert from 'node:assert/strict';
import type { IndicateursLieu } from '../src/lib/temperatures/donnees';
import { donneesTheme, jourMois, texteValeur } from '../src/lib/temperatures/themes';

/** Lieu fictif de 1959 à 2026 : valeurs simples, 2026 incomplète (jusqu'au 20 décembre). */
const A0 = 1959;
const N = 2026 - A0 + 1;
const serie = <T,>(f: (a: number) => T): T[] => Array.from({ length: N }, (_, i) => f(A0 + i));
const lieu: IndicateursLieu = {
  gel: serie((a) => (a <= 1990 ? 20 : a === 2026 ? 1 : 5)),
  gel5: serie((a) => (a === 1963 ? 9 : 0)),
  sd: serie(() => 0),
  nt: serie(() => 0),
  c30: serie((a) => (a === 2003 ? 40 : 10)),
  c35: serie((a) => (a === 2003 ? 12 : 1)),
  tx: serie((a) => ({ valeur: a === 2019 ? 40.7 : 35, jour: 206 })),
  tn: serie((a) => ({ valeur: a === 1985 ? -14.9 : -5, jour: 17 })),
  // Moyennes : 12,04°C jusqu'en 1990, puis 13,46°C (écart affiché : 13,5 − 12,0 = +1,5°C).
  tm: serie((a) => (a <= 1990 ? 12.04 : 13.46)),
  can: [{ deps: ['75', '94'], seuils: [21, 31], jours: serie((a) => (a === 2003 ? 15 : 0)), episodes: [{ jour: 16650, duree: 12, ibmx: 38.5, ibmn: 25.8 }] }],
};
const ville = { nom: 'Paris', dep: '75', lat: 48.856, lon: 2.353 };
const FIN = '2026-12-20';

// --- Jours de gel : bilan sur les années complètes, titre et fiche du record ------------------------------------------------
const gel = donneesTheme('gel', lieu, ville, A0, FIN);
assert.equal(gel.annees.length, N);
assert.equal(gel.partielle, true, '2026 s’arrête au 20 décembre');
assert.deepEqual(gel.bilan, ['1961-1990 : 20,0 jours par an', '2016-2025 : 5,0 jours par an'], 'les dix dernières années complètes, sans 2026');
assert.equal(gel.titre, '{JOURS DE GEL} À PARIS');
assert.equal(gel.fiches[0].annee, 1963, 'à égalité, les jours à −5°C départagent');
assert.equal(gel.fiches[0].lignes[2], '20 jours de gel, dont 9 à −5°C ou moins');
assert.deepEqual(gel.fiches.slice(1).map((f) => f.annee), [1959, 1960], 'puis la première année garde le rang');
assert.equal(gel.vide, undefined);
assert.ok(gel.sources.includes('2026 : jusqu’au 20/12.'));

// --- Année complète : 2026 entre dans le bilan -------------------------------------------------------------------------------
const complet = donneesTheme('gel', lieu, ville, A0, '2026-12-31');
assert.equal(complet.partielle, false);
assert.equal(complet.bilan[1], '2017-2026 : 4,6 jours par an');

// --- Série sans aucun jour : message dans le cadre ---------------------------------------------------------------------------
const nuits = donneesTheme('nuits', lieu, ville, A0, FIN);
assert.equal(nuits.vide, 'Aucune nuit tropicale depuis 1959');
assert.equal(nuits.bilan[0], '1961-1990 : 0,0 nuit par an', 'singulier sous 2');

// --- Fortes chaleurs : fiche du record -------------------------------------------------------------------------------------
const chaleur = donneesTheme('chaleur', lieu, ville, A0, FIN);
assert.deepEqual(chaleur.fiches[0].lignes, ['RECORD DE FORTES CHALEURS', '2003', '40 jours à 30°C ou plus, dont 12 à 35°C ou plus']);
assert.equal(chaleur.question, 'Vous souvenez-vous de l’été [2003] ?');

// --- Canicules : seuils du département de la commune, épisode daté --------------------------------------------------------
const canicule = donneesTheme('canicule', lieu, ville, A0, FIN);
assert.equal(canicule.panneaux[0].precision, 'seuils : 21°C la nuit, 31°C le jour, sur 3 jours');
assert.equal(canicule.fiches[0].annee, 2003);
assert.equal(canicule.fiches[0].lignes[1], 'du 3 au 14 août 2003');
assert.ok(canicule.sources.some((l) => l.includes('(seuils d’alerte, Paris)')));

// --- Records de l'année : deux cadres, dates en toutes lettres ----------------------------------------------------------------
const extremes = donneesTheme('extremes', lieu, ville, A0, FIN);
assert.equal(extremes.panneaux.length, 2);
assert.deepEqual(extremes.bilan, ['Record de chaleur : 40,7°C le 25 juillet 2019', 'Record de froid : −14,9°C le 17 janvier 1985']);
assert.equal(jourMois(2026, 1), '1er janvier');
assert.equal(jourMois(2024, 60), '29 février', 'année bissextile');

// --- Réchauffement : sans l'année incomplète, écart égal à la différence des moyennes écrites ---------------------------
const rechauffement = donneesTheme('rechauffement', lieu, ville, A0, FIN);
assert.equal(rechauffement.annees.at(-1), 2025, '2026 incomplète : pas de moyenne annuelle');
assert.equal(rechauffement.partielle, false);
assert.deepEqual(rechauffement.bilan, ['1961-1990 : 12,0°C de moyenne', '2016-2025 : 13,5°C de moyenne, +1,5°C']);
assert.equal(rechauffement.question, '+1,5°C en moyenne depuis 2016 : [vous le sentez] ?');
const p = rechauffement.panneaux[0];
assert.equal(texteValeur(p, 0.04), '0,0°C', 'écart nul : sans signe');
assert.equal(texteValeur(p, -0.04), '0,0°C');
assert.equal(texteValeur(p, -0.24), '−0,2°C');
assert.equal(texteValeur(p, 1.26), '+1,3°C');
assert.equal(texteValeur(gel.panneaux[0], 4.6), '5');

console.log('selftest-temperatures : ok');
