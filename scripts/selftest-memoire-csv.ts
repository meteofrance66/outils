// Les noms gardés après la lecture d'un gros CSV ne doivent pas retenir le fichier entier. node --expose-gc --conditions=react-server --import tsx scripts/selftest-memoire-csv.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { lireMensuels } from '../src/lib/carte-meteo/bilan-departement-serveur';
import { gelsDuFichier } from '../src/lib/carte-meteo/dernier-gel-serveur';
import { detacher } from '../src/lib/detacher';

for (const t of ['', 'CERET', 'SAINTE-LÉOCADIE Œ €', 'PRATS-DE-MOLLO-LA-PRESTE']) assert.equal(detacher(t), t);

const gc = (globalThis as { gc?: () => void }).gc;
assert.ok(gc, 'lancer avec --expose-gc');
const memoire = () => {
  gc();
  gc();
  const m = process.memoryUsage();
  return (m.heapUsed + m.external) / 1048576;
};
const NOM = 'PRATS-DE-MOLLO-LA-PRESTE';
/** Dix fichiers de 4 Mo, lus comme ceux de Météo-France ; seul le résultat est gardé. */
const retenu = (entete: string, ligne: string, lire: (texte: string) => unknown) => {
  const gz = gzipSync(`${entete}\n${`${ligne}\n`.repeat(Math.ceil((4 * 1048576) / ligne.length))}`);
  lire(gunzipSync(gz).toString('utf8'));
  const avant = memoire();
  const garde = Array.from({ length: 10 }, () => lire(gunzipSync(gz).toString('utf8')));
  const apres = memoire();
  assert.ok(JSON.stringify(garde[0]).includes(NOM), 'le nom de la station est bien lu');
  return apres - avant;
};
const colonnes = ['NUM_POSTE', 'NOM_USUEL', 'LAT', 'LON', 'ALTI', 'AAAAMMJJ', 'TN'];
const gel = retenu(colonnes.join(';'), `66150001;${NOM};42.40;2.47;750;20260115;-3.2;${'0;'.repeat(60)}`, (t) => gelsDuFichier(t.split('\n').slice(1, -1), (n) => colonnes.indexOf(n), '66', '2025-01-01'));
assert.ok(gel < 10, `dernier gel : ${gel.toFixed(1)} Mo retenus`);

const src = readFileSync('src/lib/carte-meteo/bilan-departement-serveur.ts', 'utf8');
const mesures = src.match(/const COLONNES = \[([^\]]+)\]/)![1].match(/'[A-Z0-9]+'/g)!.map((c) => c.slice(1, -1));
const mensuel = retenu(['NUM_POSTE', 'NOM_USUEL', 'LAT', 'ALTI', 'AAAAMM', ...mesures].join(';'), `66150001;${NOM};42.40;750;202601;${mesures.map(() => '1.5').join(';')}`, (t) => {
  const s = new Map();
  lireMensuels(t, s);
  return [...s.values()];
});
assert.ok(mensuel < 10, `bilan du département : ${mensuel.toFixed(1)} Mo retenus`);
console.log('OK mémoire des fichiers CSV');
