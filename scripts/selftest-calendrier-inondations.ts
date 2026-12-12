/**
 * Calendrier des inondations : regroupement en épisodes, mois dominant, égalités, seuils, synthèse ; puis contrôles de cohérence sur le
 * fichier réel (public/climat/inondations-catnat.json).
 */
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { calculer, episodesDepartement, etiquetteMois, MOIS, ORIGINE, SEUIL_EPISODES, statDepartement, synthese, type DonneesCatnat, type IdCategorie } from '../src/lib/inondations/calendrier';

const ORDRE: IdCategorie[] = ['inondation', 'nappe', 'vagues'];
const j = (iso: string) => Math.round((Date.parse(`${iso}T00:00:00Z`) - ORIGINE) / 86_400_000);
const L = (iso: string, cat = 0, communes = 1, duree = 0): [number, number, number, number] => [j(iso), duree, cat, communes];

// 1. Même date de début dans deux arrêtés : un seul épisode ; dates à 2 jours : regroupées ; à 3 jours : séparées.
{
  const e = episodesDepartement([L('1999-12-25', 0, 40), L('1999-12-25', 0, 10), L('1999-12-27'), L('2000-01-02')], ['inondation'], ORDRE, 1982, 2025);
  assert.equal(e.length, 2);
  assert.equal(e[0].mois, 11);
  assert.equal(e[0].reconnaissances, 3);
  assert.equal(e[0].communes, 51);
  assert.equal(e[1].mois, 0);
}
// 2. Chaîne de proche en proche bornée à 7 jours depuis la première date.
{
  const e = episodesDepartement([L('2010-06-01'), L('2010-06-03'), L('2010-06-05'), L('2010-06-07'), L('2010-06-09')], ['inondation'], ORDRE, 1982, 2025);
  assert.deepEqual(e.map((x) => x.reconnaissances), [4, 1]);
}
// 3. Catégories : non choisie = ignorée ; choisies ensemble = un seul épisode si les dates se touchent.
{
  const lignes = [L('2018-01-20', 0), L('2018-01-21', 1)];
  assert.equal(episodesDepartement(lignes, ['nappe'], ORDRE, 1982, 2025).length, 1);
  const deux = episodesDepartement(lignes, ['inondation', 'nappe'], ORDRE, 1982, 2025);
  assert.equal(deux.length, 1);
  assert.deepEqual(deux[0].categories, ['inondation', 'nappe']);
}
// 4. Période : un épisode compte dans l'année de sa première date de début.
{
  const e = episodesDepartement([L('1999-12-31'), L('2000-01-01')], ['inondation'], ORDRE, 2000, 2000);
  assert.equal(e.length, 0, 'épisode commencé en 1999 : hors de 2000');
}
// 5. Mois dominant, égalité, données insuffisantes, aucune donnée.
{
  const ep = (mois: number[]) => episodesDepartement(mois.map((m, i) => L(`${2000 + i}-${String(m + 1).padStart(2, '0')}-10`)), ['inondation'], ORDRE, 1982, 2025);
  const ok = statDepartement('A', ep([5, 5, 5, 9, 9, 1]));
  assert.equal(ok.statut, 'ok');
  assert.deepEqual(ok.dominants, [5]);
  assert.equal(ok.total, 6);
  assert.equal(ok.part, 0.5);
  assert.equal(etiquetteMois(ok), 'JUIN');
  const eg = statDepartement('B', ep([5, 5, 6, 6, 0]));
  assert.equal(eg.statut, 'egalite');
  assert.equal(etiquetteMois(eg), 'JUIN=JUIL');
  const peu = statDepartement('C', ep(Array.from({ length: SEUIL_EPISODES - 1 }, () => 3)));
  assert.equal(peu.statut, 'insuffisant');
  assert.equal(statDepartement('D', []).statut, 'aucun');
  const sy = synthese([ok, eg, peu, statDepartement('D', []), statDepartement('E', ep([4, 4, 5, 5, 1]))]);
  assert.equal(sy.parMois[5], 1);
  assert.equal(sy.egalitesMemeSaison, 1, 'juin = juillet : même saison (été)');
  assert.equal(sy.egalitesEntreSaisons, 1, 'mai = juin : printemps et été');
  assert.equal(sy.parSaison.ete, 2);
  assert.equal(sy.insuffisants, 1);
  assert.equal(sy.aucun, 1);
}

// 6. Fichier réel.
const d = JSON.parse(readFileSync('public/climat/inondations-catnat.json', 'utf8')) as DonneesCatnat;
const codes = Object.keys(d.deps).sort();
assert.equal(codes.length, 96, '96 départements métropolitains');
assert.ok(codes.every((c) => /^(\d\d|2A|2B)$/.test(c)), 'pas de code d’outre-mer');
for (const cats of [['inondation'], ['nappe'], ['vagues'], ['inondation', 'nappe', 'vagues']] as IdCategorie[][]) {
  const st = calculer(d, codes, cats, 1982, 2025);
  for (const s of st) {
    assert.equal(s.mois.reduce((a, b) => a + b, 0), s.total);
    if (s.total) assert.equal(s.mois[s.dominants[0]], s.maximum);
    // Il y a toujours au moins autant de reconnaissances départementales que d'épisodes (dédoublonnage).
    assert.ok(s.reconnaissances >= s.total);
  }
  const sy = synthese(st);
  const repartis = sy.parMois.reduce((a, b) => a + b, 0) + sy.egalites + sy.insuffisants + sy.aucun;
  assert.equal(repartis, 96, 'chaque département dans une seule case');
  console.log(`${cats.join(' + ')} : ${sy.episodes} épisodes ; ${sy.parMois.flatMap((n, i) => (n ? [`${MOIS[i]} ${n}`] : [])).join(', ')} ; égalités ${sy.egalites}, insuffisants ${sy.insuffisants}, sans épisode ${sy.aucun}`);
}
console.log('calendrier-inondations : OK');
