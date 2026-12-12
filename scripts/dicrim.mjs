/**
 * Prépare les données de l'outil « Risques majeurs : l'information communale est-elle renseignée ? » (DICRIM dans la base GASPAR).
 *
 * Usage :
 *   node scripts/dicrim.mjs <dossier GASPAR> <dossier COG>
 *
 *   - <dossier GASPAR> : contenu de https://files.georisques.fr/GASPAR/gaspar.zip, dont dicrim_gaspar_AAAA-MM-JJ.csv et
 *     ddrm_risq_gaspar_AAAA-MM-JJ.csv (la date du nom de fichier est la date d'extraction) ;
 *   - <dossier COG> : v_commune_2026.csv et v_mvt_commune_2026.csv (Code officiel géographique 2026, Insee).
 *
 * Ce que contiennent les fichiers (vérifié sur l'extraction ; la documentation officielle des champs n'est pas publiée) :
 *   - dicrim_gaspar : cod_commune ; lib_commune ; dat_publi_dicrim. Une ligne par DICRIM enregistré, parfois deux pour une commune.
 *     Aucun lien vers le document, aucun champ « existence déclarée ». Les dates tombent presque toutes un 1er janvier ou un
 *     31 décembre : seule l'année est exploitable (l'API Géorisques ne publie d'ailleurs que « annee_publication »). Valeurs
 *     particulières : chaîne vide, et 1900-01-01 00:09:21, valeur par défaut que l'on retrouve aussi dans d'autres fichiers GASPAR.
 *   - ddrm_risq_gaspar : cod_commune ; lib_commune ; lib_risque ; num_risque. Risques recensés pour la commune dans le dossier
 *     départemental sur les risques majeurs (DDRM), codés par famille (11 inondation, 12 mouvement de terrain…) et sous-type (112…).
 *
 * Sortie : public/climat/dicrim/donnees.json (table des communes du COG 2026 en métropole, valeurs brutes et effectifs de contrôle).
 * Les contours communaux sont ceux de « L'eau qui manque » (public/climat/eau-qui-manque/), même référentiel COG 2026.
 */
import fs from 'node:fs';
import path from 'node:path';

const [dossierGaspar, dossierCog] = process.argv.slice(2);
if (!dossierGaspar || !dossierCog) {
  console.error('usage : node scripts/dicrim.mjs <dossier GASPAR> <dossier COG>');
  process.exit(1);
}
const SORTIE = 'public/climat/dicrim';
/** Métropole et Corse : départements 01 à 95, 2A, 2B. */
const METRO = (dep) => (/^(\d\d|2[AB])$/.test(dep) && !dep.startsWith('9')) || /^9[0-5]$/.test(dep);
const depDe = (code) => (code.startsWith('97') ? code.slice(0, 3) : code.slice(0, 2));

const trouver = (prefixe) => {
  const f = fs.readdirSync(dossierGaspar).filter((n) => n.startsWith(prefixe) && n.endsWith('.csv')).sort().pop();
  if (!f) throw new Error(`fichier ${prefixe}*.csv introuvable dans ${dossierGaspar}`);
  return f;
};
const fichierDicrim = trouver('dicrim_gaspar_');
const fichierRisques = trouver('ddrm_risq_gaspar_');
const extraction = /(\d{4}-\d\d-\d\d)/.exec(fichierDicrim)?.[1];
if (!extraction) throw new Error(`date d'extraction absente du nom ${fichierDicrim}`);
const anExtraction = Number(extraction.slice(0, 4));

// ——— CSV (séparateur « ; » pour GASPAR, « , » pour le COG ; guillemets doublés) ———
function* lignesCsv(texte, sep) {
  let i = 0;
  const n = texte.length;
  while (i < n) {
    const ligne = [];
    let champ = '';
    let guill = false;
    for (; i < n; i++) {
      const c = texte[i];
      if (guill) {
        if (c === '"') {
          if (texte[i + 1] === '"') {
            champ += '"';
            i++;
          } else guill = false;
        } else champ += c;
      } else if (c === '"') guill = true;
      else if (c === sep) {
        ligne.push(champ);
        champ = '';
      } else if (c === '\n' || c === '\r') {
        if (c === '\r' && texte[i + 1] === '\n') i++;
        i++;
        break;
      } else champ += c;
    }
    ligne.push(champ);
    if (ligne.length > 1 || ligne[0]) yield ligne;
  }
}
function lireCsv(fichier, sep) {
  const it = lignesCsv(fs.readFileSync(fichier, 'utf8').replace(/^\uFEFF/, ''), sep);
  const entete = it.next().value;
  return { entete, lignes: [...it].map((l) => Object.fromEntries(entete.map((k, i) => [k, l[i] ?? '']))) };
}
const exiger = (entete, noms, fichier) => {
  for (const n of noms) if (!entete.includes(n)) throw new Error(`${fichier} : colonne ${n} absente (colonnes : ${entete.join(', ')})`);
};

// ——— Référentiel des communes (COG 2026) et successeurs des anciens codes ———
const cog = lireCsv(path.join(dossierCog, 'v_commune_2026.csv'), ',').lignes.filter((c) => c.TYPECOM === 'COM' && METRO(c.DEP));
const COMMUNES = new Map(cog.map((c) => [c.COM, { nom: c.LIBELLE, dep: c.DEP }]));
const suivants = new Map();
for (const m of lireCsv(path.join(dossierCog, 'v_mvt_commune_2026.csv'), ',').lignes) {
  if (m.TYPECOM_AP !== 'COM' || m.COM_AV === m.COM_AP) continue;
  if (!suivants.has(m.COM_AV)) suivants.set(m.COM_AV, new Set());
  suivants.get(m.COM_AV).add(m.COM_AP);
}
/** Commune 2026 qui a succédé à un code (fusions, communes nouvelles) ; null si scission ou code inconnu. */
function actuel(code) {
  const vus = new Set();
  let c = code;
  while (!COMMUNES.has(c)) {
    if (vus.has(c)) return null;
    vus.add(c);
    const s = suivants.get(c);
    if (!s || s.size !== 1) return null;
    c = [...s][0];
  }
  return c;
}

// ——— DICRIM : classement de chaque valeur brute ———
/** 'date' (année exploitable), 'vide', 'defaut' (1900-01-01), 'invalide' (format inconnu ou année hors 1980-extraction). */
function classerValeur(v) {
  const t = v.trim();
  if (!t) return { type: 'vide', annee: null };
  if (t.startsWith('1900-01-01')) return { type: 'defaut', annee: null };
  const m = /^(\d{4})-(\d\d)-(\d\d)( \d\d:\d\d:\d\d)?$/.exec(t);
  if (!m) return { type: 'invalide', annee: null };
  const an = Number(m[1]);
  if (an < 1980 || an > anExtraction || Number(m[2]) < 1 || Number(m[2]) > 12 || Number(m[3]) < 1 || Number(m[3]) > 31) return { type: 'invalide', annee: null };
  return { type: 'date', annee: an };
}

const controle = { fichiers: { dicrim: fichierDicrim, risques: fichierRisques } };
const dic = lireCsv(path.join(dossierGaspar, fichierDicrim), ';');
exiger(dic.entete, ['cod_commune', 'dat_publi_dicrim'], fichierDicrim);
const valeursParCode = new Map();
const types = { date: 0, vide: 0, defaut: 0, invalide: 0 };
const jourMois = {};
for (const l of dic.lignes) {
  const code = l.cod_commune.trim();
  const v = l.dat_publi_dicrim;
  const c = classerValeur(v);
  types[c.type]++;
  if (c.type === 'date') jourMois[v.slice(5, 10)] = (jourMois[v.slice(5, 10)] ?? 0) + 1;
  if (!valeursParCode.has(code)) valeursParCode.set(code, []);
  valeursParCode.get(code).push(v.trim());
}
controle.dicrim = {
  lignes: dic.lignes.length,
  codes: valeursParCode.size,
  codesEnDouble: [...valeursParCode.values()].filter((v) => v.length > 1).length,
  valeurs: types,
  jourMoisDesDates: Object.entries(jourMois).sort((a, b) => b[1] - a[1]).slice(0, 5),
};

// ——— Risques recensés (DDRM) ———
const ris = lireCsv(path.join(dossierGaspar, fichierRisques), ';');
exiger(ris.entete, ['cod_commune', 'num_risque', 'lib_risque'], fichierRisques);
const risquesParCode = new Map();
const libelles = {};
for (const l of ris.lignes) {
  const code = l.cod_commune.trim();
  const num = /^\d+$/.test(l.num_risque) ? Number(l.num_risque) : 0; // « AUTRE » → 0
  libelles[num] ??= l.lib_risque;
  if (!risquesParCode.has(code)) risquesParCode.set(code, new Set());
  risquesParCode.get(code).add(num);
}
controle.risques = { lignes: ris.lignes.length, codes: risquesParCode.size };

// ——— Rattachement au COG 2026 ———
const sourcesDe = new Map(); // code 2026 → codes GASPAR rattachés
const nonApparies = { dicrim: [], risques: [] };
const horsMetro = { dicrim: 0, risques: 0 };
for (const [nomFichier, table] of [['dicrim', valeursParCode], ['risques', risquesParCode]]) {
  for (const code of table.keys()) {
    if (!code || !METRO(depDe(code))) {
      if (code && !METRO(depDe(code))) horsMetro[nomFichier]++;
      else nonApparies[nomFichier].push(code || '(vide)');
      continue;
    }
    const a = actuel(code);
    if (!a) {
      nonApparies[nomFichier].push(code);
      continue;
    }
    if (!sourcesDe.has(a)) sourcesDe.set(a, new Set());
    sourcesDe.get(a).add(code);
  }
}
controle.rattachement = { horsMetro, nonApparies };

// Départements sans aucun risque recensé dans l'extraction : données indisponibles, pas « aucun risque ».
const depsAvecRisques = new Set();
for (const code of risquesParCode.keys()) {
  const a = code && METRO(depDe(code)) ? actuel(code) : null;
  if (a) depsAvecRisques.add(COMMUNES.get(a).dep);
}
const depsSansRisques = [...new Set(cog.map((c) => c.DEP))].filter((d) => !depsAvecRisques.has(d)).sort();
controle.departementsSansRisqueRecense = depsSansRisques;

// Table : [nom, dep, valeurs DICRIM brutes (« | »), risques (codes « . »), drapeaux, anciens codes ou 0]
// drapeaux : 1 = valeurs portées par un ancien code (commune fusionnée), 2 = plusieurs lignes DICRIM, 4 = département sans risque
// recensé dans l'extraction (données indisponibles).
const communes = {};
const comptes = { communes: 0, avecLigneDicrim: 0, viaAncienCode: 0, plusieursLignes: 0, avecRisque: 0 };
for (const [code, c] of [...COMMUNES].sort()) {
  comptes.communes++;
  const sources = [...(sourcesDe.get(code) ?? [])].sort();
  let drap = 0;
  // DICRIM : la ligne du code actuel si elle existe, sinon celles des anciens codes rattachés.
  let valeurs = valeursParCode.get(code) ?? null;
  if (!valeurs) {
    const anciens = sources.filter((s) => s !== code && valeursParCode.has(s));
    if (anciens.length) {
      valeurs = anciens.flatMap((s) => valeursParCode.get(s));
      drap |= 1;
      comptes.viaAncienCode++;
    }
  }
  if (valeurs) comptes.avecLigneDicrim++;
  if (valeurs && valeurs.length > 1) {
    drap |= 2;
    comptes.plusieursLignes++;
  }
  const risques = new Set();
  for (const s of sources) for (const r of risquesParCode.get(s) ?? []) risques.add(r);
  if (risques.size) comptes.avecRisque++;
  if (depsSansRisques.includes(c.dep)) drap |= 4;
  const anciens = sources.filter((s) => s !== code);
  communes[code] = [c.nom, c.dep, valeurs ? valeurs.join(' | ') : null, [...risques].sort((a, b) => a - b).join('.'), drap, anciens.length ? anciens : 0];
}
controle.communes = comptes;

fs.mkdirSync(SORTIE, { recursive: true });
const donnees = {
  source: 'Géorisques, base nationale GASPAR (ministère de la Transition écologique) : fichiers dicrim_gaspar et ddrm_risq_gaspar',
  url: 'https://www.data.gouv.fr/datasets/base-nationale-de-gestion-assistee-des-procedures-administratives-relatives-aux-risques-gaspar',
  telechargement: 'https://files.georisques.fr/GASPAR/gaspar.zip',
  licence: 'Licence Ouverte Etalab 2.0',
  referentiel: 'Code officiel géographique 2026 (Insee) ; contours Etalab 2026 (IGN Admin Express)',
  extraction,
  genere: new Date().toISOString().slice(0, 10),
  libellesRisques: libelles,
  controle,
  communes,
};
fs.writeFileSync(path.join(SORTIE, 'donnees.json'), JSON.stringify(donnees));
console.error(JSON.stringify(controle, null, 1));
console.error(`donnees.json : ${(fs.statSync(path.join(SORTIE, 'donnees.json')).size / 1e6).toFixed(2)} Mo`);
