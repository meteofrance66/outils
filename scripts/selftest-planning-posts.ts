import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { SUITE_66, SUJETS_66 } from '../src/lib/carte-meteo/le66';
import { cleDuPost, joursDuPlanning, MOIS_PLANNING, PLANNING, QUIZ } from '../src/lib/carte-meteo/planning-posts';

assert.equal(new Set(PLANNING.map(cleDuPost)).size, PLANNING.length, 'une clé par post');
assert.deepEqual(PLANNING.map((p) => p.date), PLANNING.map((p) => p.date).sort());
const sujets = new Set<string>([...SUJETS_66, ...SUITE_66].map((s) => s.id));
const cartes = readFileSync('src/components/carte-meteo/StudioPresse.tsx', 'utf8');
for (const p of PLANNING) {
  const tout = [p.titre, p.texte, p.note, p.outil].join('\n');
  assert.doesNotMatch(tout, /\d\s+°C|\d\s+h\s*\d| [:!?%;»]/, `typographie : ${p.titre}`);
  assert.match(p.heure, /^\d{1,2}h\d\d$/);
  assert.ok(parseFloat(p.heure.replace('h', '.')) >= 8.3, 'rien avant 8h30, le dicton reste seul');
  if (p.lien?.startsWith('/planning/')) assert.ok(existsSync(`public${p.lien}`), p.lien);
  const [, sujet, carte] = /\?(?:sujet=([\w-]+)|carte=([\w-]+))/.exec(p.lien ?? '') ?? [];
  if (sujet) assert.ok(sujets.has(sujet), p.lien);
  if (carte) assert.match(cartes, new RegExp(`^  '?${carte}'?: \\{ nom`, 'm'), p.lien);
}
assert.deepEqual(MOIS_PLANNING, ['2026-12', '2027-01', '2027-02']);
assert.equal(QUIZ.length, 26);
assert.deepEqual([...new Set(QUIZ.map((p) => p.date))].slice(0, 4), ['2026-12-30', '2027-01-31', '2027-02-28', '2027-03-31']);
assert.deepEqual([QUIZ.at(-1)!.date, QUIZ.at(-2)!.titre], ['2027-12-30', 'Quiz : les évènements marquants de 2027 dans le 66']);
assert.ok(QUIZ.some((p) => p.titre === 'Quiz : la météo d’avril dans le 66') && !QUIZ.some((p) => /d’(?![ao])/.test(p.titre)));
assert.equal(joursDuPlanning('quiz', '2027-01-01').length, 12);
const semaine = joursDuPlanning('semaine', '2026-12-28');
assert.deepEqual([semaine[0].date, semaine.at(-1)!.date, semaine.length], ['2026-12-28', '2027-01-03', 7]);
assert.ok(joursDuPlanning('reserve', '2026-12-28').flatMap((j) => j.posts).every((p) => p.reserve));
assert.ok(!joursDuPlanning('2027-02', '2026-12-28').flatMap((j) => j.posts).some((p) => p.reserve));
assert.equal(joursDuPlanning('semaine', '2028-01-01').length, 0);
console.log('Planning des posts : ok');
