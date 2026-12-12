/**
 * Calendrier des inondations : prépare public/climat/inondations-catnat.json à partir de la base GASPAR (Géorisques).
 *
 *   1. Télécharger https://files.georisques.fr/GASPAR/gaspar.zip et le décompresser ;
 *   2. node scripts/calendrier-inondations.mjs <chemin>/catnat_gaspar_AAAA-MM-JJ.csv
 *
 * Le fichier catnat_gaspar recense une ligne par commune et par péril reconnu en catastrophe naturelle : identifiant de l'arrêté
 * (id_gaspar), commune, péril, date de début et de fin de l'événement, dates de l'arrêté. Il n'a pas d'identifiant d'événement.
 *
 * Le script ne garde que les périls liés aux inondations, en métropole, et regroupe les communes d'un même département qui ont la même
 * catégorie, la même date de début et la même date de fin (une ligne par « reconnaissance départementale », avec le nombre de communes).
 * Le regroupement en épisodes (dédoublonnage) se fait ensuite dans l'outil, selon les catégories choisies : voir
 * src/lib/inondations/calendrier.ts.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';

const chemin = process.argv[2];
if (!chemin) {
  console.error('Usage : node scripts/calendrier-inondations.mjs <catnat_gaspar_AAAA-MM-JJ.csv>');
  process.exit(1);
}

/** Périls GASPAR retenus → catégorie de l'outil. COB (« Coulée de Boue », quelques lignes anciennes) rejoint ICB. */
const CATEGORIES = {
  ICB: 'inondation',
  COB: 'inondation',
  IRN: 'nappe',
  CMV: 'vagues',
};
const ORDRE = ['inondation', 'nappe', 'vagues'];
const ORIGINE = Date.UTC(1982, 0, 1);
const JOUR = 86_400_000;

const texte = readFileSync(chemin, 'utf8').replace(/^﻿/, '');
const lignes = texte.split(/\r?\n/).filter(Boolean);
const entete = lignes[0].split(';');
const col = (nom) => {
  const i = entete.indexOf(nom);
  if (i < 0) throw new Error(`Colonne absente : ${nom} (colonnes : ${entete.join(', ')})`);
  return i;
};
const [iCommune, iRisque, iDebut, iFin] = ['code_commune', 'num_risque_jo', 'date_debut', 'date_fin'].map(col);

/** Jours depuis le 1er janvier 1982 (date seule : l'heure du fichier, 01 h, 02 h ou 12 h, est un artefact de conversion). */
const jour = (iso) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? Math.round((Date.UTC(+m[1], +m[2] - 1, +m[3]) - ORIGINE) / JOUR) : null;
};

const groupes = new Map();
const comptes = { lignes: 0, retenues: 0, horsMetropole: 0, sansDate: 0, colonnes: 0, finAvantDebut: 0 };
const parPeril = {};
let premier = Infinity;
let dernier = -Infinity;
for (const ligne of lignes.slice(1)) {
  comptes.lignes++;
  const c = ligne.split(';');
  if (c.length !== entete.length) {
    comptes.colonnes++;
    continue;
  }
  const categorie = CATEGORIES[c[iRisque]];
  if (!categorie) continue;
  const commune = c[iCommune];
  if (commune.startsWith('97') || commune.startsWith('98')) {
    comptes.horsMetropole++;
    continue;
  }
  const debut = jour(c[iDebut]);
  if (debut == null) {
    comptes.sansDate++;
    continue;
  }
  let fin = jour(c[iFin]) ?? debut;
  if (fin < debut) {
    comptes.finAvantDebut++;
    fin = debut;
  }
  const dep = commune.slice(0, 2);
  const cle = `${dep}|${categorie}|${debut}|${fin}`;
  const g = groupes.get(cle) ?? { dep, categorie, debut, fin, communes: new Set() };
  g.communes.add(commune);
  groupes.set(cle, g);
  parPeril[c[iRisque]] = (parPeril[c[iRisque]] ?? 0) + 1;
  comptes.retenues++;
  premier = Math.min(premier, debut);
  dernier = Math.max(dernier, debut);
}

const deps = {};
for (const g of [...groupes.values()].sort((a, b) => a.debut - b.debut || a.fin - b.fin)) {
  (deps[g.dep] ??= []).push([g.debut, g.fin - g.debut, ORDRE.indexOf(g.categorie), g.communes.size]);
}
const versIso = (j) => new Date(ORIGINE + j * JOUR).toISOString().slice(0, 10);
const extraction = /(\d{4}-\d{2}-\d{2})/.exec(basename(chemin))?.[1] ?? null;

const sortie = {
  source: 'Géorisques, base GASPAR (arrêtés de catastrophe naturelle), fichier catnat_gaspar',
  url: 'https://files.georisques.fr/GASPAR/gaspar.zip',
  licence: 'Licence Ouverte Etalab 2.0',
  extraction,
  genere: new Date().toISOString().slice(0, 10),
  origine: '1982-01-01',
  premiereDate: versIso(premier),
  derniereDate: versIso(dernier),
  categories: ORDRE,
  perils: parPeril,
  format: '[début (jours depuis origine), durée (jours), catégorie (indice dans categories), communes]',
  deps: Object.fromEntries(Object.entries(deps).sort(([a], [b]) => a.localeCompare(b))),
};
writeFileSync('public/climat/inondations-catnat.json', JSON.stringify(sortie));
console.log({ ...comptes, groupes: groupes.size, departements: Object.keys(deps).length, parPeril, premiere: sortie.premiereDate, derniere: sortie.derniereDate, extraction });
