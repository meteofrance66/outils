import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rm, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { attendreGif, corpsMorceau, gifAttendu } from '../src/lib/carte-meteo/lien-gif';
import { CORPS_MAX, lireCorps, nomValide, ouvrirGif, recevoirMorceau } from '../src/lib/gifs-partages';

async function main() {
  const d = await mkdtemp(path.join(tmpdir(), 'gifs-'));
  process.env.GIFS_DIR = d;
  try {
    const gif = new Uint8Array(1_300_000).fill(7);
    gif.set(Buffer.from('GIF89a'));
    gif[gif.length - 1] = 0x3b;
    // Même contenu après le voyage en texte, sous la limite du serveur ; un octet changé est refusé.
    const corps = await corpsMorceau(gif.slice(0, 690_000));
    assert.ok(corps.length < CORPS_MAX);
    assert.ok(Buffer.from(gif.subarray(0, 690_000)).equals(lireCorps(JSON.parse(corps))));
    assert.throws(() => lireCorps({ ...JSON.parse(corps), octets: `R0lGOD${'A'.repeat(20)}` }), /abîmé/);
    assert.throws(() => lireCorps(null), /incorrect/);
    const base = { total: gif.length, nom: 'Été à Perpignan 9:16.gif' };
    await writeFile(path.join(d, 'vieux.part'), 'x');
    await utimes(path.join(d, 'vieux.part'), 1, 1);
    const un = await recevoirMorceau({ ...base, code: '', debut: 0, octets: gif.subarray(0, 690_000) });
    assert.equal(un.fichier, undefined);
    assert.ok(!(await readdir(d)).includes('vieux.part'), 'envoi abandonné effacé');
    await assert.rejects(recevoirMorceau({ ...base, code: un.code, debut: 5, octets: gif.subarray(5, 50) }), /interrompu/);
    const deux = await recevoirMorceau({ ...base, code: un.code, debut: 690_000, octets: gif.subarray(690_000) });
    assert.match(deux.fichier!, /^ete-a-perpignan-9-16-[0-9a-f]{10}\.gif$/);
    assert.ok(nomValide(deux.fichier!));
    assert.ok(Buffer.from(gif).equals(await readFile(path.join(d, deux.fichier!))), 'mêmes octets');
    const lu = await ouvrirGif(deux.fichier!);
    assert.equal(lu!.taille, gif.length);
    await lu!.f.close();
    for (const nom of ['../.env', '..%2f.env.gif', 'a/b.gif', 'x.part', 'absent-0123456789.gif']) assert.equal(await ouvrirGif(nom), null, nom);
    await assert.rejects(recevoirMorceau({ code: '', debut: 0, total: 20, nom: 'x', octets: new Uint8Array(20) }), /pas un GIF/);
    await assert.rejects(recevoirMorceau({ code: '../../x', debut: 3, total: 20, nom: 'x', octets: new Uint8Array(3) }), /incorrect/);
    await assert.rejects(recevoirMorceau({ ...base, total: 99_000_000, code: '', debut: 0, octets: gif.subarray(0, 100) }), /trop lourd/);
  } finally {
    await rm(d, { recursive: true, force: true });
  }
  // Seul le GIF demandé pour un lien est détourné du téléchargement, une seule fois.
  const recus: string[] = [];
  const b = new Blob(['x']);
  assert.equal(gifAttendu(b, 'a.gif'), false);
  attendreGif((_b, nom) => recus.push(nom));
  assert.equal(gifAttendu(b, 'a.jpg'), false);
  assert.equal(gifAttendu(b, 'a.gif'), true);
  assert.equal(gifAttendu(b, 'b.gif'), false);
  assert.deepEqual(recus, ['a.gif']);
  console.log('Lien du GIF : OK');
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
