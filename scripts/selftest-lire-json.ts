// Lecture des réponses JSON, compressées ou non. npx tsx scripts/selftest-lire-json.ts
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import { lireJson } from '../src/lib/carte-meteo/lire-json';

(async () => {
  const objet = { nom: 'Forêt', heures: '3h à 9h', v: [1, 2.5, null] };
  const texte = JSON.stringify(objet);
  assert.deepEqual(await lireJson(new Response(texte)), objet);
  assert.deepEqual(await lireJson(new Response(new Uint8Array(gzipSync(texte)))), objet);
  await assert.rejects(lireJson(new Response('<html>')));
  await assert.rejects(lireJson(new Response('')));
  console.log('Lecture JSON : tout est bon.');
})();
