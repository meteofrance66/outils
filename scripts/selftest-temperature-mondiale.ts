// Autotest de la température mondiale : lecture des fichiers du Met Office, base 1850-1900, records, textes de la vidéo, copie de secours.
import assert from 'node:assert/strict';
import {
  bilanMondial,
  construireSerie,
  dateEnClair,
  ecart,
  fichesMondiales,
  lireAnnuel,
  lireMensuel,
  moisEnClair,
  PREVISION_MET_OFFICE,
  previsionUtile,
  record,
  sourcesMondiales,
  suiteRecente,
  textesMondiaux,
  type SerieMondiale,
} from '../src/lib/temperature-mondiale/donnees';
import SECOURS from '../src/lib/temperature-mondiale/secours.json';

// Série fictive, en écart à 1850-1900 : 0 jusqu'en 1900, puis des années choisies pour les fiches et le classement. 2010, plus chaude
// que 2011 à 2014, arrête la suite des années les plus chaudes à 2015 ; 1944, plus chaude que 1999 à 2014, empêche une suite plus longue.
const CHOISIES: Record<number, number> = {
  ...{ 1944: 0.88, 1997: 0.78, 1998: 0.94, 2010: 1.05, 2015: 1.19, 2016: 1.3, 2017: 1.2, 2018: 1.15, 2019: 1.25, 2020: 1.28 },
  ...{ 2021: 1.12, 2022: 1.17, 2023: 1.48, 2024: 1.55, 2025: 1.43, 2026: 1.51 },
};
const ecartDe = (a: number) => CHOISIES[a] ?? (a <= 1900 ? 0 : a < 1997 ? (a - 1900) * 0.005 : 0.85);
const annees = Array.from({ length: 2026 - 1850 + 1 }, (_, k) => 1850 + k);
// Publié en écart à 1961-1990 : 0,4°C de moins.
const csvAnnuel = (liste: number[]) =>
  ['Time,Anomaly (deg C),Lower confidence limit (2.5%),Upper confidence limit (97.5%)', ...liste.map((a) => `${a},${ecartDe(a) - 0.4},${ecartDe(a) - 0.5},${ecartDe(a) - 0.3}`), ''].join('\r\n');
const csvMensuel = ['Time,Anomaly (deg C),Lower,Upper', ...Array.from({ length: 22 }, (_, k) => `${2025 + Math.floor(k / 12)}-${String((k % 12) + 1).padStart(2, '0')},1.1,1.0,1.2`)].join('\n');

const lues = lireAnnuel(csvAnnuel(annees));
assert.equal(lues.length, 177, 'en-tête et ligne vide ignorés');
const s = construireSerie(lues, lireMensuel(csvMensuel), '5.2.0.0', '2026-12-17T19:02:36.000Z');
const de = (a: number) => s.valeurs[s.annees.indexOf(a)];
assert.equal(s.decalage, -0.4);
assert.equal(de(2024), 1.55);
assert.equal(de(1850), 0);
assert.equal(s.mois, 10);
assert.equal(s.dernierMois, '2026-10');
assert.throws(() => construireSerie(lireAnnuel(csvAnnuel(annees.filter((a) => a !== 1900))), lireMensuel(csvMensuel), 'x', null), /1900/);
assert.throws(() => construireSerie(lireAnnuel(csvAnnuel(annees.slice(0, 100))), lireMensuel(csvMensuel), 'x', null), /incomplète/);
assert.throws(() => construireSerie(lues, lireMensuel(csvMensuel.split('\n').slice(0, 13).join('\n')), 'x', null), /Mois de 2026/);

assert.equal(ecart(1.547), '+1,55°C');
assert.equal(ecart(-0.067), '−0,07°C');
assert.equal(ecart(-0.004), '0,00°C');
assert.equal(ecart(0.3), '+0,30°C');
assert.equal(moisEnClair('2026-10'), 'octobre 2026');
assert.equal(dateEnClair('2026-12-10'), '10 décembre 2026');
assert.equal(dateEnClair('2027-01-01'), '1er janvier 2027');

// L'année en cours, incomplète, n'entre ni dans le record ni dans le classement, même plus chaude.
assert.deepEqual(record(s), { annee: 2024, v: 1.55 });
const chaude: SerieMondiale = { ...s, valeurs: s.valeurs.map((v, k) => (k === s.valeurs.length - 1 ? 1.7 : v)) };
assert.equal(record(chaude).annee, 2024);
assert.deepEqual(suiteRecente(s), { n: 11, debut: 2015, fin: 2025 });

const P = PREVISION_MET_OFFICE;
assert.equal(previsionUtile(s, P), P);
assert.equal(previsionUtile(s, { ...P, annee: 2026 }), null, 'année déjà publiée');
assert.equal(previsionUtile(s, { ...P, centrale: 1.9 }), null, 'centrale hors fourchette');

const fiches = fichesMondiales(s, P);
assert.deepEqual(
  fiches.map((f) => f.annee),
  [1998, 2016, 2023, 2024, 2027],
);
assert.deepEqual(fiches[0].lignes, ['NOUVEAU RECORD', '1998 : +0,94°C', 'porté par le grand El Niño de 1997-1998']);
assert.equal(fiches[2].lignes[2], '+0,31°C en un an');
assert.equal(fiches[3].lignes[2], 'première année au-dessus de 1,5°C');
assert.deepEqual(fiches[4], { annee: 2027, prevision: true, lignes: ['PRÉVISION DU MET OFFICE', '2027 : +1,70°C', 'entre +1,58°C et +1,82°C'] });
assert.deepEqual(bilanMondial(s, P), ['2024 : +1,55°C, l’année la plus chaude', 'Les 11 années les plus chaudes : 2015 à 2025', '2027 : +1,70°C prévu par le Met Office']);
assert.equal(bilanMondial(s, null).length, 2);

const t = textesMondiaux(s, P);
assert.equal(t.titre, '2027 : en route vers [un record mondial] de chaleur');
assert.equal(t.question, '2027, l’année la plus chaude [jamais mesurée] ?');
assert.equal(textesMondiaux(s, { ...P, centrale: 1.5, bas: 1.4 }).question, 'Et l’année prochaine, [un nouveau record] ?', 'pas de record annoncé');
assert.deepEqual(sourcesMondiales(s, P), ['Met Office Hadley Centre et CRU : HadCRUT5 5.2.0.0, jusqu’à octobre 2026.', 'Prévision 2027 : Met Office, 10 décembre 2026. Écart à la moyenne 1850-1900.']);

// La copie de secours du site : la vraie série, dont 2024 à +1,55°C comme dans le communiqué du Met Office.
const vraie = SECOURS as SerieMondiale;
assert.equal(vraie.annees[0], 1850);
assert.equal(vraie.valeurs.length, vraie.annees.length);
assert.equal(vraie.bas.length, vraie.annees.length);
const r = record(vraie);
assert.equal(`${r.annee} ${ecart(r.v)}`, '2024 +1,55°C');
const suite = suiteRecente(vraie);
assert.ok(suite.n >= 5, `années récentes les plus chaudes : ${suite.n}`);
console.log(`selftest-temperature-mondiale : ok (copie ${vraie.version} jusqu’à ${moisEnClair(vraie.dernierMois)}, ${suite.n} années les plus chaudes de ${suite.debut} à ${suite.fin})`);
