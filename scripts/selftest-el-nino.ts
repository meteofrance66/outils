import assert from 'node:assert/strict';
import { bilanEpoque, choixEpoque, dateHiver, echelleEpoque, couleurEpoque, titreEpoque, type CarteEpoque } from '../src/lib/carte-meteo/el-nino-epoque';
import { evenementsHiver, normaleTm, phraseEvenement, texteEpisodes, titreEpisodes, hiversElNino, mesureHiver, sousHivers, texteHivers, titreHivers, anneesEpisode, bilanElNino, casesElNino, ecart, episodes, lireErddap, lireProbas, lireRoni, lireSemaines, nomSaisonProba, nomSaisonRoni, sousElNino, texteElNino, titreElNino, type DonneesElNino } from '../src/lib/carte-meteo/el-nino';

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
// Hivers : une station fictive, 1990 à 2027 ; l'hiver 1997-1998 est 2°C plus doux et sans gel, celui en cours compté jusqu'au 27 décembre.
const annee = (tn: number, tx: number, rr: number) => Array.from({ length: 366 }, () => [tn, tx, rr]);
const releves = { tn: new Map<number, (number | null)[]>(), tx: new Map<number, (number | null)[]>(), rr: new Map<number, (number | null)[]>() };
for (let a = 1990; a <= 2027; a++) {
  const j = annee(a === 1998 || a === 1997 ? 50 : 30, a === 1998 || a === 1997 ? 150 : 130, 20);
  // Une nuit de gel par mois en temps normal.
  for (const c of [345, 10, 40]) j[c][0] = -10;
  if (a === 1997 || a === 1998) for (const c of [345, 10, 40]) j[c][0] = 50;
  releves.tn.set(a, j.map((x) => x[0]));
  releves.tx.set(a, j.map((x) => x[1]));
  releves.rr.set(a, j.map((x) => x[2]));
}
const m = mesureHiver(releves, 2000)!;
assert.equal(m.gel, 3);
assert.equal(Math.round(m.pluie), 2 * 91, 'hiver 1999-2000 : 91 jours, le 29 février compris');
assert.ok(Math.abs(m.tm - 8) < 0.1, 'moyenne des mini et des maxi');
const roniH = [...lireRoni('DJF  1998  2.20\nJFM  1998  1.50\nFMA  1998  1.00\nMAM  1998  0.60\nAMJ  1998  0.55\n'), { saison: 'NDJ', annee: 1997, v: 2.3 }].sort((a, b) => a.annee - b.annee);
const hv = hiversElNino('po', [{ id: '66136001', nom: 'Perpignan', r: releves }], roniH, '2026-12-29');
const l98 = hv.lignes.find((l) => l.annee === 1998)!;
assert.ok(Math.abs(l98.ecartTm - 2) < 0.2, `hiver 1997-1998 plus doux : ${l98.ecartTm}`);
assert.equal(l98.gel, 0);
assert.equal(l98.pluiePct, 100);
assert.match(titreHivers(hv), /et à Perpignan\s\?$/);
assert.match(sousHivers(hv), /1 hiver plus doux que la normale sur 1/);
assert.doesNotMatch(texteHivers(hv), /undefined|NaN|null/);
// Épisodes : normale 8°C ; hiver 2009-2010 avec 60 mm les 10 et 11 décembre, froid du 5 au 12 janvier, février sans pluie.
const rv = { tn: new Map<number, (number | null)[]>(), tx: new Map<number, (number | null)[]>(), rr: new Map<number, (number | null)[]>() };
for (let a = 1990; a <= 2021; a++) {
  const tn = new Array(366).fill(30);
  const tx = new Array(366).fill(130);
  const rr = new Array(366).fill(15);
  if (a === 2009) [343, 344].forEach((c) => (rr[c] = 300));
  if (a === 2010) {
    for (let c = 4; c <= 11; c++) [tn[c], tx[c]] = [-80, 20];
    for (let c = 31; c <= 58; c++) rr[c] = 0;
  }
  rv.tn.set(a, tn);
  rv.tx.set(a, tx);
  rv.rr.set(a, rr);
}
const ev = evenementsHiver([{ nom: 'Perpignan', r: rv }], [normaleTm(rv)], 2010, 90);
assert.deepEqual(ev.map((e) => e.type), ['pluie', 'froid', 'sec'], JSON.stringify(ev));
const [pl, fr, se] = ev;
assert.ok(pl.type === 'pluie' && Math.abs(pl.mm - 61.5) < 0.01);
assert.ok(fr.type === 'froid' && fr.debut === 35 && fr.fin === 42 && fr.ecart < -9 && fr.record.v === -8);
assert.ok(se.type === 'sec' && se.debut === 62 && se.fin === 89);
assert.match(phraseEvenement(fr, 2010, false)[0], /^Vague de froid du 5 au 12 janvier \(8\sjours\)$/);
assert.match(phraseEvenement(fr, 2010, false)[1], /^−1\d,\d°C par rapport à la normale\s?; −8,0°C le 5$/);
assert.match(phraseEvenement(se, 2010, true)[0], /^28.jours sans pluie à Perpignan$/);
assert.match(phraseEvenement(pl, 2010, false)[1], /^62 mm en 3.jours$/);
assert.match(titreEpisodes(hv), /^El Niño\s:\sles épisodes\nmarquants à Perpignan$/);
assert.doesNotMatch(texteEpisodes(hv), /undefined|NaN|null/);
// Cartes de l'époque : un hiver, ses cartes (pluie et neige de l'hiver, puis la grosse pluie et la vague de froid).
assert.equal(dateHiver(2010, 0), '2009-12-01');
assert.equal(dateHiver(2010, 62), '2010-02-01');
const lg = { ...l98, annee: 2010, enCours: false, evenements: ev };
const cx = choixEpoque(lg, false, null);
assert.deepEqual(cx.map((c) => [c.type, c.du, c.au, c.pct]), [
  ['pluie', '2009-12-01', '2010-02-28', true], ['neige', '2009-12-01', '2010-02-28', false], ['pluie', '2009-12-08', '2009-12-10', false], ['neige', '2010-01-05', '2010-01-12', false],
]);
assert.match(cx[3].bouton, /^❄️ Neige : vague de froid du 5 au 12 janvier$/);
const carteE: CarteEpoque = { type: 'pluie', du: '2009-12-01', au: '2010-02-28', lat: [42.7, 48.86, 43.6], lon: [2.9, 2.35, 1.44], dep: ['66', '75', '31'], v: [50, 300, null], normale: [100, 150, 120] };
const be = bilanEpoque(carteE, cx[0], 'occitanie');
assert.equal(be.moyenne, 50, 'seuls les carrés de la zone comptent');
assert.equal(Math.round(be.pct!), 50);
assert.equal(be.villes.find((v) => v.nom === 'Perpignan')!.v, 50);
assert.equal(couleurEpoque(echelleEpoque(cx[0], carteE), 50), '#e08214');
assert.match(titreEpoque(cx[3], 'po'), /^Du 5 au 12 janvier 2010\s:\nla neige dans les Pyrénées-Orientales$/);
console.log('el niño : OK', titreElNino(d, 'carte').replace('\n', ' '), '|', sousElNino(d, 'histoire'));
