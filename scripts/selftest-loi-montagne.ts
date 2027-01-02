import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bilanLoiMontagne, carteLoiMontagne, casesLoiMontagne, cheminsZones, pastilleLoiMontagne, saisonHiver, sourceLoiMontagne, sousLoiMontagne, texteLoiMontagne, titreLoiMontagne, type FichierLoiMontagne } from '../src/lib/carte-meteo/loi-montagne';
import { dansLaZone } from '../src/lib/carte-meteo/zone-de-travail';

const net = (s: string) => s.replace(/\s/g, ' ');
const interdit = /undefined|NaN|null|\b1 (janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre)/;
const f = JSON.parse(readFileSync('public/geo/loi-montagne.json', 'utf8')) as FichierLoiMontagne;
const jour = new Date('2027-01-02T12:00:00');

// Hiver : du 1er novembre au 31 mars ; d'avril à octobre, celui qui vient.
assert.deepEqual(saisonHiver(jour), { debut: 2026, fin: 2027 });
assert.deepEqual(saisonHiver(new Date('2027-03-31T12:00:00')), { debut: 2026, fin: 2027 });
assert.deepEqual(saisonHiver(new Date('2027-04-01T12:00:00')), { debut: 2027, fin: 2028 });

// Le fichier : 48 départements consultés, 34 avec des communes, les comptes d'accord avec la liste des communes.
assert.equal(f.consultes, 48);
assert.equal(Object.keys(f.departements).length, 48);
for (const [dep, d] of Object.entries(f.departements)) {
  const c = f.communes.filter((x) => x[0].slice(0, 2) === dep);
  assert.equal(c.filter((x) => x[2] === 1).length, d.toute, `${dep} : toute la commune`);
  assert.equal(c.filter((x) => x[2] === 5).length, d.partie, `${dep} : en partie`);
  assert.match(d.arrete, /^\d{4}-\d{2}-\d{2}$/, `${dep} : date de l'arrêté`);
  assert.ok(f.communesDep[dep] >= d.toute + d.partie, `${dep} : pas plus de communes que le département`);
  for (const t of [1, 5] as const) assert.equal(f.zones.some((z) => z.dep === dep && z.t === t), (t === 1 ? d.toute : d.partie) > 0, `${dep} : zone ${t}`);
}
assert.equal(new Set(f.communes.map((c) => c[0])).size, f.communes.length, 'une ligne par commune');
assert.ok(f.communes.every((c) => /^(\d{5}|2[AB]\d{3})$/.test(c[0]) && c[1].length > 1));
const chemins = cheminsZones(f);
assert.equal(chemins.length, f.zones.length);
assert.ok(chemins.every((z) => /^M[\d.]+ [\d.]+L/.test(z.d) && z.d.endsWith('Z') && !z.d.includes('NaN')));

// France.
const france = bilanLoiMontagne(f, null, 'France', 'en France', jour);
assert.deepEqual([france.total, france.toute, france.partie, france.departements.length, france.communesZone], [4166, 3999, 167, 34, 34746]);
assert.equal(france.departements[0].nom, 'Doubs');
assert.equal(net(titreLoiMontagne(france)), 'Loi montagne : pneus hiver ou chaînes obligatoires dans 4 166 communes');
assert.equal(net(sousLoiMontagne(france)), 'Du 1er novembre 2026 au 31 mars 2027 : au moins 4 pneus hiver (3PMSF), ou 2 chaînes ou chaussettes à neige à bord, dans 34 départements de montagne.');
assert.equal(pastilleLoiMontagne(france), 'HIVER 2026-2027');
assert.deepEqual(casesLoiMontagne(france).annee.map((c) => net(`${c.nom} ${c.valeur} ${c.detail}`)), ['Communes concernées 4 166 sur 34 746 en France', 'Départements 34 sur 48 consultés', 'Le plus de communes Doubs 346 communes']);
const carte = carteLoiMontagne(france, chemins);
assert.equal(Object.keys(carte.couleurs).length, 0);
assert.deepEqual(carte.legende?.type === 'classes' ? carte.legende.classes.map((c) => net(c.libelle)) : [], ['Toute la commune : 3 999 communes', 'Sur certaines routes seulement : 167 communes']);
assert.equal(new Set(carte.zones!.map((z) => z.couleur)).size, 2);

// Un département : les Pyrénées-Orientales, 47 communes entières et Olette en partie.
const po = bilanLoiMontagne(f, ['66'], 'Pyrénées-Orientales', dansLaZone('departement', 'Pyrénées-Orientales'), jour);
assert.deepEqual([po.total, po.toute, po.partie, po.communesZone, po.liste?.partie], [48, 47, 1, 226, ['Olette']]);
assert.ok(po.liste!.toute.includes('Angoustrine-Villeneuve-des-Escaldes') && po.liste!.toute.includes('Font-Romeu-Odeillo-Via'));
assert.equal(net(titreLoiMontagne(po)), 'Pyrénées-Orientales : pneus hiver ou chaînes obligatoires dans 48 communes');
assert.match(net(sousLoiMontagne(po)), / 47 communes en entier, 1 sur certaines routes seulement\.$/);
assert.deepEqual(casesLoiMontagne(po).annee.map((c) => net(`${c.nom} ${c.valeur} ${c.detail}`)), ['Communes concernées 48 sur 226 dans le département', 'Toute la commune 47 et 1 en partie seulement', 'Arrêté du préfet 5 octobre 2021 dernier arrêté publié']);
assert.match(net(sourceLoiMontagne(po, f)), /Dans ce département : arrêté du 5 octobre 2021\./);
const cartePo = carteLoiMontagne(po, chemins);
assert.equal(cartePo.couleurs['11'], '#ebe8e2', 'voisins en neutre');
assert.ok(cartePo.zones!.filter((z) => z.dep !== '66').every((z) => z.couleur === '#a9c0e6' || z.couleur === '#f6cc9c'), 'zones des voisins pâlies');

// L'Isère, d'après l'arrêté du 7 janvier 2026.
const isere = bilanLoiMontagne(f, ['38'], 'Isère', dansLaZone('departement', 'Isère'), jour);
assert.deepEqual([isere.total, isere.toute, isere.partie, f.departements['38'].arrete], [172, 151, 21, '2026-01-07']);

// Un département consulté sans commune : le Gard.
const gard = bilanLoiMontagne(f, ['30'], 'Gard', dansLaZone('departement', 'Gard'), jour);
assert.deepEqual([gard.total, gard.sansCommune.map((d) => d.dep)], [0, ['30']]);
assert.equal(net(titreLoiMontagne(gard)), 'Gard : ni pneus hiver ni chaînes obligatoires');
assert.equal(net(sousLoiMontagne(gard)), 'Arrêté du préfet du 23 septembre 2021 : aucune commune retenue. La règle vaut dans 4 166 communes de 34 départements de montagne.');
assert.equal(net(casesLoiMontagne(gard).annee[2].valeur), '23 septembre 2021');

// Une région, et une zone sans département consulté.
const occitanie = bilanLoiMontagne(f, ['09', '11', '12', '30', '31', '32', '34', '46', '48', '65', '66', '81', '82'], 'Occitanie', dansLaZone('region', 'Occitanie'), jour);
assert.deepEqual([occitanie.total, occitanie.departements.length, occitanie.departements[0].nom], [438, 8, 'Lozère']);
const bretagne = bilanLoiMontagne(f, ['22', '29', '35', '56'], 'Bretagne', dansLaZone('region', 'Bretagne'), jour);
assert.equal(net(sousLoiMontagne(bretagne)), 'Aucune commune en Bretagne : la règle vaut du 1er novembre au 31 mars dans 4 166 communes de 34 départements de montagne.');
assert.equal(casesLoiMontagne(bretagne).annee[2].nom, 'Massifs');

// Textes sans trou ni « 1 novembre ».
for (const b of [france, po, isere, gard, occitanie, bretagne]) {
  const tout = [titreLoiMontagne(b), sousLoiMontagne(b), sourceLoiMontagne(b, f), texteLoiMontagne(b, sourceLoiMontagne(b, f)), JSON.stringify(casesLoiMontagne(b))].join('\n');
  assert.doesNotMatch(tout, interdit, b.zone ?? 'France');
}
assert.match(net(texteLoiMontagne(po, '')), /🛣️ Sur certaines routes seulement : Olette\./);
assert.match(net(texteLoiMontagne(france, '')), /dans 34 départements des Alpes, du Jura, des Vosges, du Massif central et des Pyrénées\./);
console.log('loi-montagne : tous les tests passent');
