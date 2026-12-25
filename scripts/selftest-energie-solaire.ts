import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { calculerSolaire, ecartSolaire, limiteJour, sourceSolaire, texteSolaire, titreSolaire, type PeriodeSolaire, type Rayonnement, type Solaire } from '../src/lib/carte-meteo/energie-solaire';
import { total } from '../src/lib/carte-meteo/pluie-manque';
import equipees from '../src/lib/carte-meteo/rayonnement-stations.json';

// Limite d'une journée claire à Perpignan : environ 31 MJ/m² en juin, 10 en décembre.
assert.ok(limiteJour(42.7, 42, 171) > 3100 && limiteJour(42.7, 42, 171) < 3500);
assert.ok(limiteJour(42.7, 42, 355) > 850 && limiteJour(42.7, 42, 355) < 1150);

const PERPI = { id: '66136001', nom: 'Perpignan', dep: '66', alt: 42 };
const bissextile = (a: number) => a % 4 === 0;
/** Chaque jour reçoit la moitié de la limite, plus ou moins selon l'année ; relevés jusqu'à la case `fin` de 2026. */
const serie = (facteur: (a: number) => number, fin = 356): Rayonnement =>
  new Map(Array.from({ length: 36 }, (_, i) => 1991 + i).map((a) => [a, Array.from({ length: 366 }, (_, c) =>
    (c === 59 && !bissextile(a)) || (a === 2026 && c > fin) ? null : Math.round(limiteJour(42.7, 42, c) * 0.5 * facteur(a)))]));
const f = (a: number) => (a === 2026 ? 1.1 : 1 + ((a % 5) - 2) / 100);
const lire = (s: Rayonnement, p: PeriodeSolaire = 'janv', a: number | null = null) => {
  const r = calculerSolaire(PERPI, 42.7, s, p, a);
  assert.ok(r && r !== 'douteux', `${p} ${a}`);
  return r as Solaire;
};

const e = lire(serie(f));
assert.equal(e.annee, 2026);
assert.ok(e.enCours);
assert.ok(Math.abs(ecartSolaire(e) - 10) <= 1, String(ecartSolaire(e)));
assert.equal(e.rang!.mouilles, 1);
assert.equal(e.estimes, 0);
assert.match(titreSolaire(e), /% d’énergie solaire en plus/);
assert.match(texteSolaire(e), /Perpignan/);
assert.match(sourceSolaire(e), /Moyenne 1991-2020/);
for (const p of ['12m', '3m'] as const) assert.ok(ecartSolaire(lire(serie(f), p)) > 5, p);

// Des jours manquants sont remplacés par la moyenne ; une journée impossible aussi.
const trous = serie(f);
for (let c = 200; c < 218; c++) trous.get(2026)![c] = null;
trous.get(2026)![100] = 3400;
const t = lire(trous);
assert.equal(t.estimes, 19);
assert.ok(Math.abs(total(t) / total(e) - 1) < 0.02);
assert.match(sourceSolaire(t), /19 jours sans mesure/);
assert.match(texteSolaire(t), /2026 \(estimation\)/);
assert.doesNotMatch(texteSolaire(e), /estimation/);

// Trop de trous : pas de carte. Capteur déréglé : signalé.
const vide = serie(f);
for (let c = 100; c < 160; c++) vide.get(2026)![c] = null;
assert.equal(calculerSolaire(PERPI, 42.7, vide, 'janv', 2026), null);
assert.equal(calculerSolaire(PERPI, 42.7, vide, '12m', null), null);
assert.equal(lire(vide).annee, 2025);
assert.equal(calculerSolaire(PERPI, 42.7, serie((a) => (a === 2026 ? 0.6 : 1)), 'janv', null), 'douteux');

// En janvier, l'année terminée s'affiche.
const j = lire(serie(f, 10));
assert.equal(j.annee, 2025);
assert.ok(!j.annees.includes(2026));

// Chaque station proposée a son historique ; Perpignan et les grandes villes en font partie.
const ids = Object.keys(equipees);
assert.ok(ids.length > 60);
for (const id of ids) assert.ok(existsSync(new URL(`../public/rayonnement/${id}.json.gz`, import.meta.url)), id);
for (const id of ['66136001', '75114001', '13054001', '06088001', '33281001', '29075001']) assert.ok(ids.includes(id), id);
console.log('Énergie solaire : tout est bon');
