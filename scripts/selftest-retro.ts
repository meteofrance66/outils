import assert from 'node:assert/strict';
import { ansDepuis, casesRetro, echelleRetro, faitsRetro, pointsRetro, sousRetro, texteRetro, titreRetro, type DonneesRetro, type StationRetro } from '../src/lib/carte-meteo/retro';

// Rétrospective : une vague de froid fictive, trois stations, la grille réduite à deux carrés.
const st = (nom: string, lat: number, lon: number, alt: number, tn: number, sansDegel: number): StationRetro => ({
  nom, lat, lon, alt, dep: '75', tn: [tn, '1997-01-02'], tx: [-2, '1997-01-01'], rr: 3, rrMax: [2, '1996-12-30'], sansDegel, gel: 10, chaud: 0,
});
const d: DonneesRetro = {
  type: 'froid', zone: 'france', du: '1996-12-23', au: '1997-01-17', lat: [48.8, 43.3], lon: [2.3, 5.4], dep: ['75', '13'], v: [-8, -4], normale: null,
  stations: [st('Luxembourg', 48.846, 2.337, 46, -11.5, 12), st('Sommet', 45, 6, 2500, -30, 26), st('Troyes-Barberey', 48.32, 4.02, 112, -21.8, 5)],
  jours: [{ date: '1996-12-29', tn: -8.8, tx: -1.3, rr: 0 }, { date: '1997-01-02', tn: -7, tx: -2, rr: 0 }],
  neigeJours: null,
};
const f = faitsRetro(d);
assert.deepEqual(f.record, { v: -21.8, nom: 'Troyes-Barberey', date: '1997-01-02' }, 'les sommets ne comptent pas');
assert.equal(f.ecart, -6);
assert.equal(f.jour?.date, '1996-12-29');
assert.deepEqual(f.sansDegel, { n: 12, nom: 'Luxembourg' });
const c = casesRetro(d, f).annee;
assert.deepEqual(c.map((x) => x.valeur), ['−21,8°C', '−6,0°C', '29 déc.', '12\u00a0jours']);
assert.equal(ansDepuis('1996-12-23', '2026-12-29'), 30);
assert.equal(ansDepuis('1996-12-30', '2026-12-29'), 29);
assert.match(titreRetro('froid', '1996-12-23', 'la vague de froid de l’hiver 1996-1997', '2026-12-29'), /^Il y a 30 ans\s:\nla vague de froid de l’hiver 1996-1997$/);
assert.match(sousRetro(d, f), /^Du 23 décembre 1996 au 17 janvier 1997 en France\s: jusqu’à −21,8°C à Troyes-Barberey$/);
const p = pointsRetro(d);
assert.equal(p[0].nom, 'Troyes-Barberey');
assert.ok(p[0].fort);
assert.ok(p.some((x) => x.nom === 'Paris' && x.valeur === '−11,5°C'), 'la station du Luxembourg écrite « Paris »');
assert.ok(!p.some((x) => x.nom === 'Sommet'));
assert.equal(echelleRetro(d).couleurs.length, echelleRetro(d).libelles.length);
assert.doesNotMatch(texteRetro(d, f, 'Titre'), /undefined|NaN|null/);
console.log('rétrospective : OK', sousRetro(d, f));
