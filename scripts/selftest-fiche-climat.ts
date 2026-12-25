// Fiche climat d'une ville (Actu, Studio Presse) : lecture de la fiche, choix de la ville, textes, couleurs.
// npx tsx --conditions=react-server scripts/selftest-fiche-climat.ts
import assert from 'node:assert/strict';
import { casesClimat, dateRecord, deLieu, jours, lireFiche, milliers, nomStation, sourceFiche, sousTitreFiche, stationDeZone, texteFiche, titreFiche, trierStations, villeDe, type StationClimat } from '../src/lib/carte-meteo/fiche-climat';
import { encreSur } from '../src/lib/carte-meteo/affiche-fiche';
import { couleurTon } from '../src/lib/carte-meteo/fiche-climat-dessin';
import { contraste } from '../src/lib/carte-meteo/affiche-controle';

const sp = (s: string) => s.replace(/[\u00a0\u202f]/g, ' ');
const S: StationClimat[] = [
  ['66136001', 'Perpignan', '66', 42, 1924, 1], ['66148001', 'Le Perthus', '66', 295, 1989, 1], ['75114001', 'Paris-Montsouris', '75', 75, 1872, 1], ['75116008', 'Longchamp', '75', 27, 2007, 1],
  ['15014004', 'Aurillac', '15', 639, 1940, 1], ['15000001', 'Marcenat', '15', 1075, 1930, 1], ['20004002', 'Ajaccio', '2A', 5, 1949, 1], ['20004009', 'Ajaccio-Milelli', '2A', 86, 1930, 0],
];
const deps = (...d: string[]) => stationDeZone(S, new Set(d))?.[1];
assert.equal(stationDeZone(S, null)?.[1], 'Perpignan');
assert.deepEqual([deps('66'), deps('75', '66'), deps('75'), deps('15'), deps('2A'), deps('92')], ['Perpignan', 'Perpignan', 'Paris-Montsouris', 'Aurillac', 'Ajaccio', 'Paris-Montsouris']);
assert.deepEqual(trierStations(S.filter((s) => s[2] === '66')).map((s) => s[1]), ['Perpignan', 'Le Perthus']);

// Fiche de Perpignan, valeurs publiées par Météo-France (extrait).
const tx = [12.6, 13.4, 16.6, 19.0, 22.5, 27.2, 29.5, 29.4, 25.7, 21.2, 16.0, 13.1];
const mois = tx.map((x, i) => ({ mois: i + 1, tx_moy: x, tn_moy: x - 9, tm_moy: x - 4.5, rr_moy: i === 10 ? 80.2 : i === 6 ? 15.1 : 50, insol_moy: 200, tx_record: 30 + i / 10, tx_record_date: '05-2001', tn_record: -i, tn_record_date: '04-1925', rr_record: 40 + i, rr_record_date: '23-1959', raf_record: 30, raf_record_date: '07-1996' }));
Object.assign(mois[5], { tx_record: 42.4, tx_record_date: '28-2019' });
Object.assign(mois[1], { tn_record: -11, tn_record_date: '11-1956' });
Object.assign(mois[10], { rr_record: 222, rr_record_date: '12-1999', tn_record: -11, tn_record_date: '03-1999' });
Object.assign(mois[0], { raf_record: 45.6, raf_record_date: '24-2009' });
const annee = { tx_moy: 20.5, tm_moy: 16, tn_moy: 11.6, rr_moy: 1578.3, insol_moy: 2488.6, tx_record: 42.4, tx_record_date: '2019', tn_record: -11, tn_record_date: '1956', rr_record: 222, rr_record_date: '1999', raf_record: 45.6, raf_record_date: '2009', tx_30: 36, tx_25: 109, tn_0: 9.1, rr_1: 54.2, raf_16: 117.1 };
const brut = { records_periode: 'du 01/11/1924 au 02/12/2026', months: mois, annee };
const f = lireFiche(brut, S[0])!;
assert.deepEqual([f.du, f.au, f.records.chaud, f.records.froid, f.records.pluie.date], ['1924-11-01', '2026-12-02', { v: 42.4, date: '2019-06-28' }, { v: -11, date: '1956-02-11' }, '1999-11-12']);
const c = casesClimat(f);
assert.deepEqual(c.annee.map((x) => sp(`${x.nom} ${x.valeur}`)), ['Température 16,0°C', 'Pluie 1 578 mm', 'Soleil 2 489 h', 'Mois le plus chaud Juillet']);
assert.deepEqual(c.jours.map((x) => x.valeur), ['9', '36', '54', '117']);
assert.deepEqual(c.records.map((x) => `${x.valeur} ${x.detail}`), ['42,4°C 28 juin 2019', '−11,0°C 11 février 1956', '222 mm 12 novembre 1999', '164 km/h 24 janvier 2009']);
assert.equal(titreFiche(f), 'Le climat de Perpignan');
assert.deepEqual([['Besancon', '25'], ['Lyon-Bron', '69'], ['La Roche sur Yon', '85'], ['Le Perthus', '66']].map(([nom, dep]) => villeDe({ nom, dep })), ['Besançon', 'Lyon', 'La Roche-sur-Yon', 'Le Perthus']);
assert.deepEqual(['Marignane', 'Clermont-Fd', 'St-Girons', 'FORMIGUERES', 'BORDEAUX-MERIGNAC'].map(nomStation), ['Marseille-Marignane', 'Clermont-Ferrand', 'Saint-Girons', 'Formiguères', 'Bordeaux-Mérignac']);
assert.match(sp(sousTitreFiche(f)), /à 42 m d’altitude \(Pyrénées-Orientales\)$/);
assert.match(sourceFiche(f), /du 01\/11\/1924 au 02\/12\/2026/);
const texte = sp(texteFiche(f));
assert.match(texte, /1 578 mm de pluie par an, en 54 jours\. Le mois le plus arrosé est novembre \(80 mm\), le plus sec juillet \(15 mm\)\. Le soleil brille 2 489 heures/);
assert.match(texte, /9 jours de gel et 36 jours à 30°C ou plus/);
assert.doesNotMatch(texte, /undefined|NaN|null|Celsius/);

// Sans soleil, sans vent : d'autres cases, trois records ; date du record inconnue : l'année seule.
const g = lireFiche({ ...brut, months: mois.map((m) => ({ ...m, insol_moy: null, tx_record: 1 })), annee: { ...annee, insol_moy: null, raf_16: null, raf_record: null } }, S[1])!;
assert.equal(g.records.chaud.date, '2019');
const cg = casesClimat(g);
assert.deepEqual([cg.annee[2].nom, cg.annee[2].valeur, cg.jours[3].nom, cg.records.length], ['Mois le plus arrosé', 'Novembre', 'Jours à 25°C', 3]);
assert.equal(titreFiche(g), 'Le climat du Perthus');
assert.equal(lireFiche({ ...brut, months: mois.slice(1) }, S[0]), null);
assert.equal(lireFiche({ ...brut, annee: { ...annee, rr_moy: null } }, S[0]), null);

assert.deepEqual(['Ajaccio', 'Les Martys', 'Élancourt', 'La Rochelle', 'Cap Béar'].map(deLieu), ['d’Ajaccio', 'des Martys', 'd’Élancourt', 'de La Rochelle', 'du Cap Béar']);
assert.deepEqual([0, 0.02, 0.2, 2.96, 3.4, 117.1].map(jours), ['0', '0,0', '0,2', '3,0', '3', '117']);
assert.deepEqual([999, 2488.6, 12345].map((v) => sp(milliers(v))), ['999', '2 489', '12 345']);
assert.deepEqual(['2019-08-01', '1956'].map(dateRecord), ['1er août 2019', '1956']);
for (const ton of ['temperature', 'pluie', 'soleil', 'gel', 'chaleur', 'vent'] as const) {
  const fond = couleurTon(ton, f);
  const encre = encreSur(fond) === '#ffffff' ? [255, 255, 255] : [32, 32, 32];
  assert.ok(contraste(encre, fond) >= 4, ton);
}
console.log('✓ fiche climat');
