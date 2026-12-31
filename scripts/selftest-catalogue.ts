import assert from 'node:assert/strict';
import { codesDeLaZone, dansLaZone, nomDeLaZone } from '../src/lib/carte-meteo/zone-de-travail';
import { mareesDeZone } from '../src/lib/carte-meteo/studio-presse';
import { sujetsAnniversaires } from '../src/lib/carte-meteo/sujets-anniversaires';
import { existsSync, readFileSync } from 'node:fs';
import { CATALOGUE, FAMILLES, PAR_ADRESSE, SITES, TABLEAUX_JOURS, TOUTES_ENTREES, cheminDe, normaliser } from '../src/lib/studio/catalogue';
import { THEMES_DES_CARTES } from '../src/lib/carte-meteo/themes-presse';
import { hubs } from '../src/lib/tools/hubs';
import { chercher } from '../src/lib/studio/recherche';
import { entreeActive } from '../src/lib/studio/page-active';
import { ideesCreations, lireVeilleThemes } from '../src/lib/studio/idees-creations';
import { ajouterProduction, modeleValide, productionValide, resumeModele, territoireValide } from '../src/lib/studio/modeles';

// --- Les adresses des anciens menus (MenuHaut, MenuLateral, NavPagesDeTravail au 31/12/2026) sont toutes reprises ---------------
const ANCIENNES = `/classements/ /outils/ /outils/actu/ /outils/actu/?carte=tableau-j-1-j0 /outils/actu/?carte=tableau-j-2-j-1 /outils/actu/?carte=tableau-j0-j1
/outils/animation-releves/ /outils/calendrier-inondations/ /outils/carte-meteo-info/ /outils/carte-meteo-info/?cartes=alertes /outils/carte-meteo-info/?cartes=bilan
/outils/carte-meteo-info/?cartes=bilan-mois /outils/carte-meteo-info/?cartes=europe /outils/carte-meteo-info/?cartes=france-isobares /outils/carte-meteo/
/outils/carte-meteo/16-jours/ /outils/carte-meteo/animations/ /outils/carte-meteo/bilan-france/ /outils/carte-meteo/bilan-mois/ /outils/carte-meteo/carte-alerte/
/outils/carte-meteo/carte-au-choix/ /outils/carte-meteo/studio-video/ /outils/carte-meteo/tendances-par-theme/ /outils/carte-meteo/tendances/ /outils/carte-meteo/video/
/outils/carte-meteo/video/?format=facebook&zone=66 /outils/carte-meteo/video/?format=facebook&zone=FR /outils/carte-meteo/video/?zone=66&abonne=1
/outils/carte-meteo/video/?zone=66&special=ete /outils/carte-meteo/video/?zone=66&special=montagne /outils/carte-meteo/video/?zone=66&type=alerte
/outils/carte-meteo/video/?zone=66&type=cartes /outils/carte-meteo/video/?zone=66&type=tendance /outils/climat-2100/ /outils/coefficients-maree/ /outils/dicrim/
/outils/eau-qui-manque/ /outils/gelees-et-canicules/ /outils/graph/ /outils/graph/?graphique=annees-chaudes /outils/graph/?graphique=annees-chaudes&forme=rayures
/outils/le-66-en-chiffres/ /outils/neige-3d/ /outils/neige-france/ /outils/neige-noel/ /outils/nuits-tropicales/ /outils/observations-en-direct/ /outils/ombres-europe/
/outils/pluies-et-secheresses/ /outils/previsions-saisonnieres/ /outils/probabilite-neige/ /outils/pyrenees-orientales/ /outils/pyrenees-orientales/#animation
/outils/pyrenees-orientales/#animation-releves /outils/pyrenees-orientales/#carte /outils/pyrenees-orientales/#infos /outils/pyrenees-orientales/#planche
/outils/pyrenees-orientales/#planche-champs /outils/records-temperature/ /outils/releves-en-direct/ /outils/studio-presse/ /outils/studio-reseaux-sociaux/
/outils/tab-val/ /outils/temperature-mondiale/ /outils/temperatures-en-direct/ /outils/tendance-9-mois-france/ /outils/vagues-chaleur-froid/`
  .split(/\s+/)
  .filter(Boolean);
const CARTES_ANCIENNES = 'abri-vent activites altitude-zero amplitude brouillard bulletin-neige confort-nuit contraste el-nino fissures gelees-evolution jours-sans-degel meteo-routes neige-semaine neige-stations nouvel-an pluie-365 pluies-extremes production-eolienne production-solaire quiz retro surchauffe temperature-mer vacances-routes vagues'.split(' ');
const adresses = new Set(TOUTES_ENTREES.map((e) => e.href));
for (const a of [...ANCIENNES, ...CARTES_ANCIENNES.map((c) => `/outils/studio-presse/?carte=${c}`)]) assert.ok(adresses.has(a), `adresse perdue : ${a}`);

// --- Chaque adresse interne mène à une page qui existe ------------------------------------------------------------------------
const idsActu = new Set([...readFileSync('src/components/carte-meteo/ActuAffiches.tsx', 'utf8').matchAll(/\{ id: '([^']+)'/g)].map((m) => m[1]));
const slugsHubs = new Set(hubs.map((h) => h.slug));
for (const e of CATALOGUE) {
  assert.ok(e.href.startsWith('/') && !e.externe, `adresse interne attendue : ${e.href}`);
  const chemin = cheminDe(e.href);
  const page = chemin === '/outils' ? 'src/app/(site)/outils/page.tsx' : `src/app/(site)${chemin}/page.tsx`;
  const hub = /^\/[a-z-]+$/.test(chemin) && slugsHubs.has(chemin.slice(1));
  assert.ok(existsSync(page) || hub, `page absente pour ${e.href}`);
  assert.ok(e.href.split('#')[0].split('?')[0].endsWith('/'), `barre finale manquante (trailingSlash) : ${e.href}`);
  const carte = new URLSearchParams(e.href.split('?')[1] ?? '').get('carte');
  if (chemin === '/outils/studio-presse' && carte) assert.ok(Object.hasOwn(THEMES_DES_CARTES, carte), `carte du Studio inconnue : ${carte}`);
  if (chemin === '/outils/actu' && carte) assert.ok(idsActu.has(carte), `affiche d'Actu inconnue : ${carte}`);
}
for (const e of SITES) assert.ok(e.externe && e.href.startsWith('https://'), `site lié : ${e.href}`);

// --- Chaque carte du Studio est trouvable (catalogue, ou tableaux des jours ouverts dans Actu) --------------------------------
const tableaux = new Set<string>(TABLEAUX_JOURS.map((t) => t.studio));
for (const c of Object.keys(THEMES_DES_CARTES)) {
  assert.ok(tableaux.has(c) || adresses.has(`/outils/studio-presse/?carte=${c}`), `carte du Studio absente du catalogue : ${c}`);
}

// --- Pas de doublon, chaque famille a ses outils, libellés non vides --------------------------------------------------------
const vus = new Set<string>();
for (const e of TOUTES_ENTREES) {
  assert.ok(!vus.has(e.href), `adresse en double : ${e.href}`);
  vus.add(e.href);
  assert.ok(e.libelle.trim().length > 2, `libellé vide : ${e.href}`);
  assert.ok(FAMILLES.some((f) => f.id === e.famille), `famille inconnue : ${e.famille}`);
}
for (const f of FAMILLES) assert.ok(TOUTES_ENTREES.some((e) => e.famille === f.id), `famille vide : ${f.id}`);

// --- Recherche : accents, synonymes, plusieurs mots -------------------------------------------------------------------------
assert.equal(normaliser('Marées’été'), 'marees ete');
const premiers = (q: string) => chercher(q, TOUTES_ENTREES).slice(0, 5).map((e) => e.href);
assert.ok(premiers('marees').includes('/outils/coefficients-maree/'), 'marées');
assert.ok(premiers('tramontane').length > 0, 'tramontane');
assert.ok(premiers('pare-brise').includes('/outils/studio-presse/?carte=gelee-blanche'), 'pare-brise');
assert.ok(premiers('etat des routes').includes('/outils/studio-presse/?carte=meteo-routes'), 'état des routes');
assert.ok(premiers('quiz').includes('/outils/studio-presse/?carte=quiz'), 'quiz');
assert.ok(premiers('records').length >= 3, 'records');
assert.equal(premiers('neige')[0] !== undefined, true, 'neige');
assert.deepEqual(chercher('', TOUTES_ENTREES), []);
assert.deepEqual(chercher('zzzzqqq', TOUTES_ENTREES), []);
// Le libellé passe avant les mots-clés : « Rafales d’hier » avant une carte qui ne cite les rafales que dans ses mots.
const rafales = chercher('rafales', TOUTES_ENTREES);
assert.ok(normaliser(rafales[0].libelle).includes('rafales'), 'rafales : libellé en tête');

// --- Page active : les paramètres et l'ancre l'emportent sur la page seule -----------------------------------------------
assert.equal(entreeActive(TOUTES_ENTREES, '/outils/studio-presse/', 'carte=quiz', ''), '/outils/studio-presse/?carte=quiz');
assert.equal(entreeActive(TOUTES_ENTREES, '/outils/studio-presse/', '', ''), '/outils/studio-presse/');
assert.equal(entreeActive(TOUTES_ENTREES, '/outils/studio-presse/', 'carte=inconnue', ''), '/outils/studio-presse/');
assert.equal(entreeActive(TOUTES_ENTREES, '/outils/pyrenees-orientales/', '', 'planche'), '/outils/pyrenees-orientales/#planche');
assert.equal(entreeActive(TOUTES_ENTREES, '/outils/pyrenees-orientales', '', ''), '/outils/pyrenees-orientales/');
assert.equal(entreeActive(TOUTES_ENTREES, '/outils/carte-meteo/video/', 'zone=66&type=alerte&format=x', ''), '/outils/carte-meteo/video/?zone=66&type=alerte');
assert.equal(entreeActive(TOUTES_ENTREES, '/outils/carte-meteo/video/', 'format=facebook&zone=66', ''), '/outils/carte-meteo/video/?format=facebook&zone=66');
assert.equal(entreeActive(TOUTES_ENTREES, '/page-inconnue/', '', ''), null);

// Tableau de bord à /outils/, l'ancienne liste de tous les outils à /outils/tous/.
assert.equal(PAR_ADRESSE.get('/outils/')?.famille, 'accueil');
assert.equal(PAR_ADRESSE.get('/outils/tous/')?.libelle, 'Tous les outils');
// Zone du tableau de bord : départements et tournure, sans les contours.
assert.deepEqual(codesDeLaZone('dep:66'), ['66']);
assert.ok(codesDeLaZone('reg:Occitanie').includes('66') && codesDeLaZone('reg:Occitanie').length === 13);
assert.equal(codesDeLaZone('france').length, 96);
assert.equal(nomDeLaZone('departement', 'Occitanie', '66'), 'Pyrénées-Orientales');
assert.equal(dansLaZone('region', 'Occitanie'), 'en Occitanie');
assert.equal(dansLaZone('france', 'France'), 'en France');
// Anniversaires : même sujet que le Studio, avec l'épisode dans l'identifiant (lien ?episode=).
assert.ok(sujetsAnniversaires('2026-12-31').some((s) => s.id === 'anniv-neige-1984-12-31' && s.carte === 'retro'));

// Grandes marées : pas sur la Méditerranée.
const marees = [{ pic: '2027-01-24', coef: 107 }];
assert.equal(mareesDeZone(marees, (d) => d === '66').length, 0);
assert.equal(mareesDeZone(marees, (d) => codesDeLaZone('reg:Occitanie').includes(d)).length, 0);
assert.equal(mareesDeZone(marees, (d) => codesDeLaZone('reg:Bretagne').includes(d)).length, 1);
assert.equal(mareesDeZone(marees, () => true).length, 1);

// Modèles (lot 7) : vérifications du serveur.
assert.ok(PAR_ADRESSE.has('/outils/mes-modeles/'));
assert.deepEqual(territoireValide({ niveau: 'departement', departement: '66', region: 'x' }), { niveau: 'departement', region: '', departement: '66' });
assert.equal(territoireValide({ niveau: 'departement', departement: '999' }), null);
assert.equal(territoireValide({ niveau: 'region', region: 'Atlantide' }), null);
assert.ok(territoireValide({ niveau: 'region', region: 'Occitanie' }));
assert.equal(modeleValide({ nom: '  ', logo: 'alertesmeteo' }), null);
assert.equal(modeleValide({ nom: 'Vide' }), null);
assert.deepEqual(modeleValide({ nom: 'L’Indépendant', logo: 'pays-catalan-hd', destination: 'presse', territoire: { niveau: 'departement', departement: '66' } }), {
  nom: 'L’Indépendant', logo: 'pays-catalan-hd', destination: 'presse', territoire: { niveau: 'departement', region: '', departement: '66' },
});
assert.equal(modeleValide({ nom: 'x', logo: 'inconnu', destination: 'fax' }), null);
assert.equal(modeleValide({ nom: 'a'.repeat(200), destination: 'tv' })!.nom.length, 60);
assert.equal(productionValide({ outil: 'https://ailleurs.fr/', fichier: 'a.jpg' }), null);
assert.equal(productionValide({ outil: '//ailleurs.fr/', fichier: 'a.jpg' }), null);
const prod = { quand: '2026-12-31T16:00:00.000Z', ...productionValide({ outil: '/outils/actu/', titre: 'Actu', fichier: 'affiche.jpg', territoire: 'France' })! };
assert.equal(ajouterProduction([prod], { ...prod, quand: '2026-12-31T16:00:05.000Z' }).length, 1);
assert.equal(ajouterProduction([prod], { ...prod, quand: '2026-12-31T16:00:30.000Z' }).length, 2);
assert.equal(resumeModele({ territoire: { niveau: 'departement', region: '', departement: '66' }, logo: 'pays-catalan-hd', destination: 'facebook' }, () => 'Pyrénées-Orientales'), 'Pyrénées-Orientales · Météo Pays Catalan (haute qualité) · Facebook');

// Idées de créations : thèmes de la veille, du plus cité au moins cité, cartes nommées par le catalogue.
const veille = { maj: '2026-12-31T14:40Z', sites: 4, articles: 6, articles_po: 1, france: { neige: 1, vent: 3, pluie: 5, feu: 1, mer: 1, records: 1, soleil: 1, froid: 1, chaleur: 1, secheresse: 1 }, po: { vent: 1 } };
assert.equal(lireVeilleThemes(veille, Date.parse('2026-12-31T20:00Z')), veille);
assert.equal(lireVeilleThemes(veille, Date.parse('2027-01-01T08:00Z')), null);
const idees = ideesCreations(veille, [{ carte: 'retro' }, { carte: 'tempetes' }]);
assert.deepEqual(idees.slice(0, 2).map((i) => i.theme), ['pluie', 'vent']);
assert.equal(idees[1].po, 1);
assert.equal(idees[1].cartes[0], 'tempetes');
assert.ok(idees.every((i) => i.cartes.length > 0 && i.cartes.length <= 3));
for (const c of idees.flatMap((i) => i.cartes)) assert.ok(PAR_ADRESSE.has(`/outils/studio-presse/?carte=${c}`) || TABLEAUX_JOURS.some((t) => t.studio === c), c);
assert.deepEqual(ideesCreations(null), []);

console.log(`selftest-catalogue : OK (${CATALOGUE.length} entrées, ${SITES.length} sites liés, ${FAMILLES.length} familles)`);
