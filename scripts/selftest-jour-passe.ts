/** Carte d'un jour passé : dates, textes et lecture des fichiers mensuels. npx tsx --conditions=react-server scripts/selftest-jour-passe.ts */
import { anniversaire, datePassee, jourDemande, legendePasse, memeJour, pastillePasse, propositionsPasse, type JourPasse, type MesurePasse } from '../src/lib/carte-meteo/jour-passe';
import { nomLieu, stationsDuJour } from '../src/lib/carte-meteo/jour-passe-serveur';
import { longueurTitreCorrecte } from '../src/lib/carte-meteo/affiche-textes';
import { retirerAberrantes } from '../src/lib/carte-meteo/valeurs-aberrantes';
import type { ReleveTemperature } from '../src/lib/carte-meteo/obs-temperature';

let echecs = 0;
const verifier = (nom: string, ok: boolean, detail: unknown = '') => {
  if (!ok) echecs++;
  console.log(`${ok ? 'ok   ' : 'ÉCHEC'} ${nom}${ok ? '' : ` : ${JSON.stringify(detail)}`}`);
};

verifier('même jour dix ans plus tôt, 29 février', memeJour('2026-12-25', 10) === '2016-12-25' && memeJour('2024-02-29', 1) === '2023-02-28' && memeJour('2024-02-29', 4) === '2020-02-29' && memeJour('1985-01-09', -1) === '1986-01-09');
const bornes = ['1880-01-01', '2026-12-23', '2026-12-25'] as const;
verifier('jour par défaut : il y a dix ans', jourDemande('auto', ...bornes) === '2016-12-25');
verifier('jour ramené dans les bornes', jourDemande('1700-01-01', ...bornes) === '1880-01-01' && jourDemande('2026-12-25', ...bornes) === '2026-12-23');
verifier('date impossible', jourDemande('1985-13-45', ...bornes) === '2016-12-25' && jourDemande('1985-01-09', ...bornes) === '1985-01-09');

const p = (mesure: MesurePasse, jour: string): JourPasse => ({ mesure, jour, min: bornes[0], max: bornes[1], aujourdhui: bornes[2] });
verifier('anniversaire', anniversaire(p('tx', '2016-12-25')) === 'Il y a 10 ans, jour pour jour' && anniversaire(p('tx', '2025-12-25')) === 'Il y a 1 an, jour pour jour' && anniversaire(p('tx', '2016-12-24')) === '');
verifier('pastille', pastillePasse(p('tx', '2016-12-25')).join('|') === '25 DÉC. 2016|IL Y A 10 ANS' && pastillePasse(p('tx', '1985-01-09')).join('|') === '9 JANV. 1985|CE JOUR-LÀ', pastillePasse(p('tx', '1985-01-09')));
verifier('premier du mois', datePassee('1985-02-01') === '1er février 1985', datePassee('1985-02-01'));
verifier('légende', legendePasse(p('rr', '1985-01-09')) === 'mm, mercredi 9 janvier 1985', legendePasse(p('rr', '1985-01-09')));

const station = (i: number, v: number): ReleveTemperature => ({ id: String(i), nom: i ? `POSTE ${i}` : 'PERPIGNAN', dep: i ? '11' : '66', lat: 43, lon: 2, alt: 50, v, h: null, exacte: false });
const jeu = (f: (i: number) => number) => Array.from({ length: 100 }, (_, i) => station(i, f(i)));
const textes = (mesure: MesurePasse, f: (i: number) => number, jour = '2016-12-25') => propositionsPasse(p(mesure, jour), jeu(f), 1000, 'en France', true)!;
const tx = textes('tx', (i) => i / 10 - 3);
verifier('titre des maximales', tx.observees.titre.startsWith('Maximales du 25 décembre 2016\nLe plus froid : [−3,0°C] à Perpignan (Pyrénées-Orientales)\nLe plus doux : [6,9°C]'), tx.observees);
verifier('sous-titre des maximales', tx.observees.sous === 'Il y a 10 ans, jour pour jour · 30 stations sous 0°C toute la journée', tx.observees.sous);
const pluie = textes('rr', (i) => (i < 10 ? 60 : 0.4), '1985-01-09');
verifier('pluie : seuil et nombre de stations', pluie.observees.sous === '10 stations sur 100 ont reçu 50 mm ou plus en 24 heures' && pluie.presse.titre.startsWith('Jusqu’à [60,0 mm] de pluie'), pluie);
verifier('pluie : jour sec', textes('rr', () => 0.2).observees.titre.includes('[Temps sec]'));
verifier('soleil : jours sans soleil', textes('sol', (i) => (i < 50 ? 0 : 8)).observees.sous.endsWith('En moyenne 4,0 h de soleil ; pas un rayon dans 50 stations sur 100') && textes('sol', () => 0).observees.titre.includes('[Aucun soleil]'));
verifier('minimales : la plus basse en vedette', textes('tn', (i) => -i / 10).presse.titre.startsWith('Jusqu’à [−9,9°C]'));
verifier('titres assez courts', (['tx', 'tn', 'rr', 'sol'] as const).every((m) => longueurTitreCorrecte(textes(m, (i) => i / 10).observees.titre.replace(/[[\]]/g, ''))));
verifier('jamais « hier » ni « demain »', !/hier|demain/i.test(JSON.stringify([tx, pluie])));

const mois = { stations: ['66136001', '20004002', '99999999'], tx: [[131, null], [152, 160], [1, 1]], tn: [null, null, null], rr: [], sol: [] };
const postes: Parameters<typeof stationsDuJour>[1] = { '66136001': ['Perpignan', '66', 42.7, 2.9, 42], '20004002': ['Ajaccio', '20', 41.9, 8.8, 5] };
const l = stationsDuJour(mois, postes, 'tx', 0);
verifier('lecture d’un jour : dixièmes, Corse, poste inconnu', l.length === 2 && l[0].v === 13.1 && l[1].dep === '2A', l);
verifier('noms de lieux', ['Perthus(Le)', 'Epoisses Agglomeration', 'Vagney Bg', 'Perpignan-Joffre', 'St Michel L Obs'].map(nomLieu).join('|') === 'Le Perthus|Epoisses|Vagney|Perpignan-Joffre|St Michel L Obs');
verifier('mesure absente', stationsDuJour(mois, postes, 'tx', 1).length === 1 && stationsDuJour(mois, postes, 'tn', 0).length === 0 && stationsDuJour(mois, postes, 'rr', 0).length === 0);

const voisines = [...jeu(() => -20), { ...station(200, -34), nom: 'MOUTHE' }, { ...station(201, 5), nom: 'FAUSSE' }];
verifier('trou à froid gardé, mesure impossible écartée', retirerAberrantes(voisines, 17).ecartees.map((s) => s.nom).join() === 'FAUSSE' && retirerAberrantes(voisines).ecartees.length === 2);

if (echecs) process.exit(1);
console.log('Carte d’un jour passé : tout est bon');
