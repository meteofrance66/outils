import assert from 'node:assert/strict';
import {
  bilanNeigeSemaine,
  carteNeigeSemaine,
  casesNeigeSemaine,
  enClairPeriode,
  finParDefaut,
  joursNeige,
  lireNeigeSemaine,
  pourcent,
  sousNeigeSemaine,
  sujetNeigeSemaine,
  texteNeigeSemaine,
  titreNeigeSemaine,
} from '../src/lib/carte-meteo/neige-semaine';

// Grille de 2 × 2 mailles, 3 villes, 4 jours (mardi 29 décembre au vendredi 1er janvier), un seul seuil de 1 cm.
const jours = ['2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01'];
// Probabilité d'un jour seul pour chaque ville : Grenoble surtout le 30, Lille surtout le 1er, Marseille jamais.
const parJour: Record<string, number[]> = { '2026-12-29': [0, 10, 0], '2026-12-30': [80, 20, 0], '2026-12-31': [30, 30, 0], '2027-01-01': [10, 70, 2] };
const periodes = jours.flatMap((a, i) =>
  jours.slice(i).map((b) => {
    const dedans = jours.filter((j) => j >= a && j <= b);
    const villes = [0, 1, 2].map((k) => Math.min(100, Math.max(...dedans.map((j) => parJour[j][k])) + 5 * (dedans.length - 1)));
    return { debut: a, fin: b, probabilites: [[villes[0], villes[1], villes[2], 0]], villes: [villes] };
  })
);
const brut = { run: '2026-12-29T00:00:00Z', membres: 50, seuils_cm: [1], grille: { nord: 50, ouest: 3, pas: 0.25, lignes: 2, colonnes: 2 }, villes: [['Grenoble', 45.19, 5.72], ['Lille', 50.63, 3.06], ['Marseille', 43.3, 5.37]], periodes };

const f = lireNeigeSemaine(brut, '2026-12-29')!;
assert.ok(f, 'fichier lu');
assert.equal(f.periodes.length, 10);
assert.equal(lireNeigeSemaine(brut, '2026-12-31')!.periodes.length, 3, 'les périodes passées sont retirées');
assert.equal(lireNeigeSemaine({ ...brut, villes: [] }, '2026-12-29'), null);
assert.equal(lireNeigeSemaine({ ...brut, periodes: [{ ...periodes[0], villes: [[1, 2]] }] }, '2026-12-29'), null, 'tableau de villes incomplet');
assert.deepEqual(joursNeige(f), jours);

// Du mardi au dimanche : la période va jusqu'au dimanche ; s'il n'y en a pas dans le fichier, jusqu'au dernier jour.
assert.equal(finParDefaut(jours), '2027-01-01');
assert.equal(finParDefaut(['2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08', '2027-01-09', '2027-01-10']), '2027-01-03');
// Samedi : deux jours seulement jusqu'au dimanche, on va au dimanche suivant.
assert.equal(finParDefaut(['2027-01-02', '2027-01-03', '2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08', '2027-01-09', '2027-01-10']), '2027-01-10');

assert.equal(enClairPeriode('2026-12-29', '2027-01-03', '2026-12-29'), 'cette semaine');
assert.equal(enClairPeriode('2026-12-30', '2027-01-03', '2026-12-29'), 'cette semaine');
assert.equal(enClairPeriode('2026-12-29', '2027-01-01', '2026-12-29'), 'du mardi 29 décembre au vendredi 1er janvier');
assert.equal(enClairPeriode('2026-12-31', '2026-12-31', '2026-12-29'), 'le jeudi 31 décembre');

const partout = () => true;
const b = bilanNeigeSemaine(f, '2026-12-29', '2027-01-01', 0, partout, false)!;
assert.deepEqual(b.classees.map((v) => [v.nom, v.p]), [['Grenoble', 95], ['Lille', 85], ['Marseille', 17]]);
assert.deepEqual(b.quand, [{ jour: '2026-12-30', lieux: ['Alpes'] }, { jour: '2027-01-01', lieux: ['Nord'] }], 'chaque région le jour le plus probable');
assert.deepEqual(bilanNeigeSemaine(f, '2026-12-29', '2027-01-01', 0, partout, true)!.quand.map((q) => q.lieux), [['Grenoble'], ['Lille']], 'un département : les villes');
assert.equal(bilanNeigeSemaine(f, '2026-12-29', '2027-01-05', 0, partout, false), null, 'période absente');
assert.equal(bilanNeigeSemaine(f, '2026-12-29', '2027-01-01', 0, (lat) => lat < 46, false)!.villes.length, 2, 'villes de la zone seulement');

const c = casesNeigeSemaine(b);
assert.equal(c.annee.length, 4);
assert.deepEqual(c.annee.slice(0, 2).map((x) => [x.nom, x.valeur]), [['Mercredi 30', 'Alpes'], ['Vendredi 1er', 'Nord']]);
assert.deepEqual(c.annee.slice(2).map((x) => [x.nom, x.valeur]), [['Marseille', '17 %'], ['Lille', '85 %']], 'grandes villes ensuite');

const carte = carteNeigeSemaine(f, b, 0);
assert.equal(carte.points.length, 16, 'grille trois fois plus fine');
assert.equal(carte.legende.length, 6);
assert.deepEqual(carte.villes.map((v) => [v.nom, v.grand]), [['Marseille', '17 %'], ['Lille', '85 %'], ['Grenoble', '95 %']], 'grandes villes d’abord');
assert.notEqual(carte.villes[0].couleur, '#eef2f6', 'étiquette lisible même à moins de 10 %');
assert.equal(pourcent(2), '< 5 %');

assert.equal(titreNeigeSemaine(b, '2026-12-29'), 'Probabilité qu’il neige\ndu mardi 29 décembre au vendredi 1er janvier');
assert.match(sousNeigeSemaine(b), /^Du mardi 29 décembre au vendredi 1er janvier · au moins 1 cm de neige, ville par ville$/);
const texte = texteNeigeSemaine(b, 'en France', '2026-12-29');
assert.doesNotMatch(texte, /undefined|NaN|null|demain/);
assert.match(texte, /Grenoble \(95 %\)/);
assert.equal(sujetNeigeSemaine(b, 'en France', '2026-12-29').length, 1);
assert.equal(sujetNeigeSemaine({ ...b, max: 20 }, 'en France', '2026-12-29').length, 0);
console.log('neige de la semaine : OK', JSON.stringify(b.quand));
