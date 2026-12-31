import assert from 'node:assert/strict';
import { donneesArchive } from '../src/lib/carte-meteo/retro-archives';
import { ansDepuis, EPISODES_CELEBRES, casesRetro, echelleRetro, faitsRetro, pointsRetro, sourceRetro, sousRetro, texteRetro, titreRetro, type DonneesRetro, type StationRetro } from '../src/lib/carte-meteo/retro';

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

// Neige avec hauteur au sol : la ville la plus enneigée, au jour de sa plus grosse couche.
const nLat = [42.7, 42.62, 42.5];
const nLon = [2.9, 2.42, 2.04];
const dn: DonneesRetro = {
  type: 'neige', zone: 'po', du: '2010-03-07', au: '2010-03-09', lat: nLat, lon: nLon, dep: ['66', '66', '66'], v: [4, 13, 23], normale: null, stations: [], jours: [],
  neigeJours: [{ date: '2010-03-07', pct: 10 }, { date: '2010-03-08', pct: 96 }, { date: '2010-03-09', pct: 80 }],
  neigeH: { idx: [0, 1, 2], jours: [{ date: '2010-03-07', h: [0, 0, 5] }, { date: '2010-03-08', h: [4, 13, 23] }, { date: '2010-03-09', h: [3, 12, 21] }] },
};
const fn = faitsRetro(dn);
assert.deepEqual(fn.neige?.ville, { nom: 'Font-Romeu', cm: 23, date: '2010-03-08' });
assert.equal(casesRetro(dn, fn).annee[0].valeur, '23\u00a0cm');
assert.match(sousRetro(dn, fn), /jusqu’à 23\u00a0cm de neige à Font-Romeu$/);
assert.deepEqual(pointsRetro(dn).map((x) => `${x.nom} ${x.valeur}`), ['Perpignan 4\u00a0cm', 'Prades 13\u00a0cm', 'Font-Romeu 23\u00a0cm', 'Rivesaltes 4\u00a0cm']);
assert.equal(echelleRetro(dn).titre, 'Neige au sol (cm)');

// Pluies d'après les cartes Météo-France « Pluies extrêmes » : l'Aïguat de 1940.
const da = donneesArchive('pe-1940')!;
const fa = faitsRetro(da);
assert.match(sousRetro(da, fa), /jusqu’à 1\s?930\u00a0mm à Saint-Laurent-de-Cerdans$/);
assert.equal(da.archive!.film.jours.length, 6, 'rien, puis la fin de chacun des 5 jours');
assert.deepEqual(da.archive!.film.jours[0].h.every((x) => x === 0), true);
assert.ok(pointsRetro(da).some((p) => p.nom === 'Les Cortalets'), 'les noms de la carte, sans renommage par la grande ville voisine');
assert.ok(!pointsRetro(da).some((p) => p.nom === 'Prades'));
assert.ok(EPISODES_CELEBRES.filter((e) => e.archive && e.type === 'pluie').length === 15);
assert.doesNotMatch(texteRetro(da, fa, 'Titre'), /undefined|NaN|null/);

// Neige du 8 mars 2010 refaite d'après les hauteurs relevées sur place (et non la grille SIM2, qui l'écrase).
assert.equal(EPISODES_CELEBRES.find((e) => e.id === 'neige-2010')?.archive, 'neige-2010');
const dr = donneesArchive('neige-2010')!;
const fr = faitsRetro(dr);
assert.equal(dr.type, 'neige');
assert.match(sousRetro(dr, fr), /^Le 8 mars 2010 dans les Pyrénées-Orientales\s:\sjusqu’à 110\u00a0cm de neige à Caudiès-de-Conflent$/);
assert.deepEqual(casesRetro(dr, fr).annee.map((c) => `${c.nom} ${c.valeur} ${c.detail}`), [
  'Le plus enneigé 110\u00a0cm Caudiès-de-Conflent, 8 mars',
  'Sous 200 m 81\u00a0cm Montesquieu-des-Albères',
  'Perpignan 35\u00a0cm 8 mars',
  '50\u00a0cm ou plus 13 relevés sur 21',
]);
const pr = pointsRetro(dr);
assert.ok(pr.some((p) => p.nom === 'Céret' && p.valeur === '47\u00a0cm'));
assert.ok(!pr.some((p) => p.nom === 'Ascou'), 'les relevés des départements voisins colorent les bords, sans étiquette');
assert.match(sourceRetro(dr), /L’Indépendant/);
assert.equal(echelleRetro(dr).titre, 'Neige au sol (cm)');
// La même neige en France, dans le sud et sur le pourtour méditerranéen : tous les relevés, étiquettes dans la zone seulement.
for (const [z, n] of [['france', 159], ['sud', 149], ['mediterranee', 97]] as const) {
  const dz = donneesArchive(`neige-2010-${z}`)!;
  assert.equal(dz.zone, z);
  assert.equal(EPISODES_CELEBRES.find((e) => e.id === `neige-2010-${z}`)?.zone, z);
  const cz = casesRetro(dz, faitsRetro(dz)).annee;
  assert.equal(cz[2].nom + ' ' + cz[2].valeur + ' ' + cz[2].detail, 'En ville 35\u00a0cm Perpignan', 'un relevé de la ville même, pas d’une commune voisine');
  assert.equal(cz[3].detail, `relevés sur ${n}`);
  assert.match(sourceRetro(dz), /jusqu’à 40 km d’un relevé/);
  assert.equal(pointsRetro(dz).find((p) => p.fort)?.nom, 'Caudiès-de-Conflent', 'le plus enneigé mis en avant, même à 1 635 m');
}
assert.ok(!pointsRetro(donneesArchive('neige-2010-mediterranee')!).some((p) => p.nom === 'Toulouse'), 'Toulouse hors du pourtour méditerranéen');
assert.doesNotMatch(texteRetro(dr, fr, 'Titre'), /undefined|NaN|null/);
console.log('rétrospective : OK', sousRetro(d, f), '|', sousRetro(dn, fn), '|', sousRetro(da, fa), '|', sousRetro(dr, fr));
