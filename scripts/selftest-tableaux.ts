/** Palmarès des températures et tableau de deux journées : `npx tsx scripts/selftest-tableaux.ts`. */
import { ecartTexte, lignes2J, mesureDeVille, sous2J, texte2J, titre2J, type DeuxJours } from '../src/lib/carte-meteo/deux-jours';
import { dansLieu } from '../src/lib/carte-meteo/liste';
import { palmares, textePalmares, titrePalmares, type BrutPalmares, type FichierPalmares, type LignePalmares } from '../src/lib/carte-meteo/palmares';

let echecs = 0;
const verifier = (nom: string, ok: boolean) => {
  console.log(`${ok ? 'OK   ' : 'ECHEC'} ${nom}`);
  if (!ok) echecs++;
};
const x66: BrutPalmares[] = [[26.7, '19251229', '1', 22, 3], [30.5, '19990110', '2', 14, 20], [24, '19851216', '2', 12, 14], [23.5, '19851216', '1', 21, 14], [27.9, '19010101', '1', null, 0], [25.1, '19611212', '1', 22, 9], [25, '19391201', '3', 21, 4]];
const f: FichierPalmares = { fin: '2026-12-24', stations: { 1: ['PERPIGNAN', 42.7, 2.87, 42], 2: ['CAPTEUR', 42.6, 2.8, 30], 3: ['MONTAGNE', 42.5, 2.1, 1500], 4: ['PAU-UZEIN', 43.4, -0.4, 183] }, x: { 66: x66, 64: [[27.2, '19851204', '4', 24, 12], [25, '19611204', '4', 22, 6]] }, n: { 66: [] } };
const o = { sens: 'x' as const, nb: 5, deps: null, depuis: 0, unique: false, altMax: null };
const tous = palmares(f, o);
verifier('la plus forte valeur est en tête', tous.lignes[0].v === 27.2 && tous.lignes[0].jour === '1985-12-04');
verifier('une valeur isolée ou invérifiable est écartée', !tous.lignes.some((l) => l.v === 30.5 || l.v === 27.9));
verifier('une station voisine confirme une valeur que le département ne confirme pas', palmares(f, { ...o, nb: 20 }).lignes.some((l) => l.v === 24));
verifier('les ex æquo partagent leur rang', tous.lignes.filter((l) => l.v === 25).every((l) => l.rang === 4) && tous.lignes.length === 5);
verifier('une seule ligne par ville', palmares(f, { ...o, unique: true }).lignes.length === 4);
verifier('zone, années et altitude', palmares(f, { ...o, deps: new Set(['66']), depuis: 1950 }).lignes.length === 3 && !palmares(f, { ...o, altMax: 800 }).lignes.some((l) => l.alt > 800));
const vive = (v: number): LignePalmares => ({ v, jour: '2026-12-25', nom: 'Eus', dep: '66', alt: 387, recente: true });
verifier('une mesure récente entre dans le palmarès', palmares(f, o, [vive(26)]).lignes[2].nom === 'Eus' && palmares(f, o, [vive(26)]).hors === null);
verifier('une mesure récente trop faible reste sous le palmarès', palmares(f, o, [vive(20)]).hors?.v === 20);
verifier('nom de la zone', ['sur les Pyrénées-Orientales', 'sur la Gironde', 'sur l’Aude', 'sur Paris', 'en France', 'sur le Gard'].map(dansLieu).join() === 'dans les Pyrénées-Orientales,en Gironde,dans l’Aude,à Paris,en France,dans le Gard');
verifier('titre', titrePalmares('x', 11, 'en France') === 'Les températures les plus élevées en France en décembre');
const d: DeuxJours = {
  jours: ['2026-12-26', '2026-12-27'], aujourdhui: '2026-12-26', heure: 10, modeles: ['AROME', 'Harmonie'],
  villes: [{ nom: 'Lyon', dep: '69', x: [10.4, 4.6], n: [2, null] }, { nom: 'Lille', dep: '59', x: [5.6, 8.4], n: [1, 1] }, { nom: 'Brest', dep: '29', x: [-0.3, 0.2], n: [1, 1] }, { nom: 'Perpignan', dep: '66', x: [18, 17], n: [5, 4] }],
};
const l = lignes2J(d, 'x', 3, 'ecart');
verifier('écart entre les valeurs écrites', l[0].nom === 'Lyon' && l[0].a === 10 && l[0].b === 5 && l[0].ecart === -5);
verifier('Perpignan est toujours là', l.length === 3 && l.some((v) => v.nom === 'Perpignan'));
verifier('une ville sans l’une des valeurs est laissée de côté', lignes2J(d, 'n', 4, 'nom').every((v) => v.nom !== 'Lyon'));
verifier('écart nul', ecartTexte(0) === 'pareil' && ecartTexte(3) === '+3°C' && ecartTexte(-3) === '−3°C');
const st = [{ nom: 'CAIXAS', lat: 42.587, lon: 2.68, alt: 347, v: 22.5 }, { nom: 'ILLE-SUR-TET', lat: 42.66, lon: 2.614, alt: 158, v: 20.4 }];
verifier('une ville de plaine ne prend pas la mesure d’une station perchée', mesureDeVille(st, { nom: 'Thuir', lat: 42.632, lon: 2.755, alt: 100 }) === 20.4 && mesureDeVille(st, { nom: 'Caixas', lat: 42.59, lon: 2.68, alt: 400 }) === 22.5 && mesureDeVille(st.slice(0, 1), { nom: 'Thuir', lat: 42.632, lon: 2.755, alt: 100 }) === null);
const textes = [titre2J(d, 'x'), sous2J(l, d), texte2J(l, d, 'x', 'en France'), textePalmares(tous.lignes, null, 'x', 11, 'en France', '')].join(' ');
verifier('jamais « demain », et les jours sont nommés', !/demain/i.test(textes) && /samedi/.test(textes) && /dimanche/.test(textes));
console.log(echecs ? `${echecs} échec(s)` : 'Tout est bon.');
process.exit(echecs ? 1 : 0);
