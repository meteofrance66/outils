import assert from 'node:assert/strict';
import { anneesEpisode, bilanElNino, casesElNino, ecart, episodes, lireErddap, lireProbas, lireRoni, lireSemaines, nomSaisonProba, nomSaisonRoni, sousElNino, texteElNino, titreElNino, type DonneesElNino } from '../src/lib/carte-meteo/el-nino';

// Fichiers de la NOAA, tels qu'ils arrivent (extraits).
const roni = lireRoni('SEAS   YR  ANOM\nDJF  1997 -0.40\nJFM  1997 -0.20\nFMA  1997  0.10\nMAM  1997  0.60\nAMJ  1997  1.00\nMJJ  1997  1.50\nJJA  1997  1.90\nJAS  1997  2.10\nASO  1997  2.28\nSON  1997  2.20\nOND  1997  2.00\nNDJ  1997  1.80\nDJF  1998  1.20\nJFM  1998  0.70\nFMA  1998  0.30\nMAM  1998  0.70\nAMJ  1998  0.90\n');
assert.equal(roni.length, 17);
assert.deepEqual(roni[8], { saison: 'ASO', annee: 1997, v: 2.28 });
// L'ancien fichier ONI (avec la température) se lit aussi.
assert.equal(lireRoni(' SEAS  YR   TOTAL   ANOM\n  SON 2026  29.44   2.73\n')[0].v, 2.73);
const eps = episodes(roni);
assert.equal(eps.length, 2, 'un épisode fini, un en cours (même court)');
assert.equal(anneesEpisode(eps[0], roni), '1997-1998');
assert.equal(eps[0].pic, 2.28);
assert.ok(eps[1].enCours);

const sem = lireSemaines(' 02SEP1981     20.6-0.1     24.8-0.1     26.5-0.2     28.3-0.3\n 23DEC2026     28.4 5.2     30.1 4.9     30.2 3.6     29.7 1.4\n');
assert.deepEqual(sem[1], { date: '2026-12-23', nino12: 5.2, nino3: 4.9, nino34: 3.6, nino4: 1.4 });
assert.equal(sem[0].nino34, -0.2, 'écart négatif collé à la température');

const { probas, emise } = lireProbas('<p>Issued December 2026</p><table><tr><td>NDJ</td><td>Nov Dec Jan</td><td>0</td><td>0</td><td>100</td></tr><tr><td>DJF</td><td>Dec Jan Feb</td><td>0</td><td>1</td><td>99</td></tr><tr><td>MAM</td><td>Mar Apr May</td><td>0</td><td>15</td><td>85</td></tr></table>');
assert.equal(emise, '2026-12');
assert.equal(probas[0].milieu, '2026-12');
assert.equal(probas[1].milieu, '2027-01');
assert.deepEqual(nomSaisonProba(probas[0]), { mois: 'nov.–janv.', annee: '2026-27' });
assert.deepEqual(nomSaisonProba(probas[1]), { mois: 'déc.–févr.', annee: '2026-27' });
assert.equal(nomSaisonRoni({ saison: 'SON', annee: 2026 }), 'sept.–nov. 2026');

// Carte : deux morceaux de part et d'autre de 180°, terres à null.
const morceau = (lons: number[]) => ({ table: { rows: [40, 39.4].flatMap((lat) => lons.map((lon) => ['2026-12-27T12:00:00Z', lat, lon, lon === 130.025 ? null : 1.5])) } });
const lignes = Array.from({ length: 60 }, (_, k) => 130.025 + 0.6 * k);
const carte = lireErddap([morceau(lignes.filter((x) => x < 180)), morceau(lignes.filter((x) => x >= 180).map((x) => x - 360))], 0.6);
assert.ok(carte);
assert.equal(carte!.nLon, 60);
assert.equal(carte!.v[0], null, 'terre');
assert.equal(carte!.v[1], 15);
assert.equal(carte!.date, '2026-12-27');

assert.equal(ecart(3.6), '+3,6°C');
assert.equal(ecart(-0.44, 2), '−0,44°C');

const d: DonneesElNino = { carte, semaines: sem, roni: [...roni, { saison: 'MJJ', annee: 1998, v: 2.4 }], probas, emise };
const b = bilanElNino(d);
assert.equal(b.jusqua?.saison, 'MAM', 'El Niño probable jusqu’à la dernière saison à 50 % ou plus');
assert.match(titreElNino(d, 'carte'), /^El Niño très fort\ndans le Pacifique$/);
assert.match(sousElNino(d, 'prevision'), /jusqu’en mars–mai 2027/);
assert.equal(casesElNino(d).annee.length, 4);
assert.doesNotMatch(texteElNino(d), /undefined|NaN|null/);
console.log('el niño : OK', titreElNino(d, 'carte').replace('\n', ' '), '|', sousElNino(d, 'histoire'));
