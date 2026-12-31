/** Comptes du site : inscription, validation, sessions, liens, fichier. Travaille dans un dossier temporaire. */
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as C from '../src/lib/comptes';

const depart = process.cwd();
const dossier = mkdtempSync(join(tmpdir(), 'comptes-'));
process.chdir(dossier);
process.env.SITE_PASSWORD = 'commun-de-test';

async function tester() {
  assert.equal(await C.compteDeSession('a.9999999999.b'), null, 'sans fichier');
  const essai = { nom: 'Test', email: 'Test@Exemple.fr', message: '', motDePasse: 'un-bon-mot-de-passe' };
  const c = await C.creerCompte(essai);
  assert.ok(c);
  assert.equal(await C.creerCompte({ ...essai, email: 'test@exemple.fr', motDePasse: 'autre-mot-de-passe' }), null, 'adresse déjà prise');
  assert.ok(!readFileSync('data/comptes.json', 'utf8').includes(essai.motDePasse), 'mot de passe jamais en clair');
  assert.equal((await C.verifier('TEST@exemple.fr', essai.motDePasse))?.id, c.id);
  assert.equal(await C.verifier(c.email, 'faux-mot-de-passe'), null);

  const acces = (jeton: string) => C.accesAutorise((n) => (n === C.COOKIE_COMPTE ? jeton : undefined));
  const session = await C.jetonSession(c);
  assert.equal(await acces(session), false, 'en attente');
  await C.changerEtat(c.id, 'accepte');
  assert.equal(await acces(session), true, 'accepté');
  assert.equal(await acces(session.slice(0, -1) + (session.endsWith('0') ? '1' : '0')), false, 'signature modifiée');
  const [id, exp, sig] = session.split('.');
  assert.equal(await acces(`${id}.${Number(exp) + 999}.${sig}`), false, 'durée modifiée');
  assert.equal(await acces(''), false, 'sans cookie');

  // Un jeton ne sert qu'à son usage.
  assert.equal(await C.compteDeMotDePasse(session), null);
  assert.equal(await C.compteDeDecision(session), null);
  const lien = new URL(await C.lienMotDePasse(c)).searchParams.get('j')!;
  assert.equal(await acces(lien), false);
  assert.equal((await C.compteDeMotDePasse(lien))?.id, c.id);

  await C.changerMotDePasse(c.id, 'un-nouveau-mot-de-passe');
  assert.equal(await C.compteDeMotDePasse(lien), null, 'lien utilisable une fois');
  assert.equal(await acces(session), false, 'anciennes sessions fermées');
  const nouveau = (await C.compteParId(c.id))!;
  const session2 = await C.jetonSession(nouveau);
  assert.equal(await acces(session2), true);
  await C.changerEtat(c.id, 'refuse');
  assert.equal(await acces(session2), false, 'accès retiré : session fermée aussitôt');

  // Traces : IP et navigateur de l'inscription, des connexions (10 au plus) et des mauvais mots de passe (5 au plus).
  const tracee = await C.creerCompte({ ...essai, email: 'trace@exemple.fr', ip: '203.0.113.7', ua: 'Navigateur de test' });
  assert.deepEqual(tracee?.inscription, { ip: '203.0.113.7', ua: 'Navigateur de test' });
  for (let i = 0; i < 12; i++) await C.noterConnexion(tracee!.id, `198.51.100.${i}`, 'UA');
  for (let i = 0; i < 7; i++) await C.noterEchec(tracee!.id, '192.0.2.1', 'UA');
  const lu = (await C.compteParId(tracee!.id))!;
  assert.equal(lu.connexions, 12);
  assert.equal(lu.traces?.length, 10);
  assert.equal(lu.traces?.[0].ip, '198.51.100.11', 'la plus récente d’abord');
  assert.equal(lu.vu, lu.traces?.[0].quand);
  assert.equal(lu.echecs?.length, 5);
  await C.supprimerCompte(tracee!.id);

  // Inscriptions simultanées : aucune perdue.
  await Promise.all(Array.from({ length: 8 }, (_, i) => C.creerCompte({ ...essai, email: `p${i}@exemple.fr` })));
  assert.equal((await C.listerComptes()).length, 9);
  await C.supprimerCompte(c.id);
  assert.equal(await C.compteParId(c.id), null);

  // Fichier abîmé : personne n'entre par un compte, et il n'est pas écrasé.
  writeFileSync('data/comptes.json', '{abîmé');
  const erreur = console.error;
  console.error = () => {};
  assert.equal(await acces(session2), false);
  console.error = erreur;
  await assert.rejects(C.creerCompte({ ...essai, email: 'x@exemple.fr' }));
  assert.equal(readFileSync('data/comptes.json', 'utf8'), '{abîmé');
  console.log('Comptes : OK');
}

tester().finally(() => {
  process.chdir(depart);
  rmSync(dossier, { recursive: true, force: true });
});
