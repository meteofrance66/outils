import { toolRegistry } from '../src/lib/tools/registry';
import { defaultValues, run } from '../src/lib/tools/engine';
import * as R from '../src/lib/obs/rankings';
import * as MF from '../src/lib/obs/meteofrance';
import { fromClimato } from '../src/lib/obs/climato';
import { matchStations, parseSynop } from '../src/lib/obs/synop';
import marignane from './fixtures/normales-13054001.json';
import { regrouperMorceaux } from '../src/lib/carte-meteo/fronts';
import { sousPlafondAltitude } from '../src/lib/carte-meteo/stations-bilan';
import { pluiesMaximales, pointDepuisSerie, rafaleDeJour } from '../src/lib/carte-meteo/previsions-modeles';
import { compterMots, propositionsTitres, typographieFr } from '../src/lib/carte-meteo/affiche-textes';
import { noter, verifierDonnees, verifierTextes } from '../src/lib/carte-meteo/affiche-controle';
import { mesuresAberrantes } from '../src/lib/carte-meteo/valeurs-aberrantes';
import { nomPropre } from '../src/lib/carte-meteo/noms-stations';
import { libelleTaille, largeurImpressionValide, suffixeFichier, tailleCanevas, tailleExport } from '../src/lib/carte-meteo/formats-export';
import { lireDemandeTexte, nettoyerNarration, sansParentheses } from '../src/lib/carte-meteo/texte-ia';

let fail = 0;
const eq = (name: string, cond: boolean, info = '') => { if (!cond) { fail++; console.error('✗', name, info); } else console.log('✓', name); };

// Chaque outil doit calculer avec ses valeurs par défaut.
for (const t of toolRegistry) {
  const o = run(t, { ...defaultValues(t), ...(t.slug === 'intemperies-btp' ? { commune: 'Lyon', date: '2026-01-15' } : {}), ...(t.slug === 'lever-coucher-soleil' ? { date: '2026-01-15' } : {}) } as never);
  eq(`${t.slug}: valeurs par défaut valides`, o.ok, JSON.stringify(o));
  eq(`${t.slug}: intro 50-100 mots`, (() => { const n = t.intro.split(/\s+/).length; return n >= 50 && n <= 100; })(), String(t.intro.split(/\s+/).length));
  for (const r of t.related) eq(`${t.slug}: lien ${r} existe`, toolRegistry.some((x) => x.slug === r));
}
const get = (s: string, v: Record<string, string | boolean>) => {
  const t = toolRegistry.find((x) => x.slug === s)!;
  const o = run(t, { ...defaultValues(t), ...v });
  return o.ok ? o.result : o;
};
const r1: any = get('mm-pluie-litres', { mm: '20', surface: '100' });
eq('20 mm x 100 m² = 2 000 L', r1.metrics[1].value.replace(/\s/g, '') === '2000', JSON.stringify(r1.metrics));
const r3: any = get('distance-orage', { secondes: '9' });
eq('9 s ≈ 3,1 km', r3.headline.value === '3,1', r3.headline.value);
const r4: any = get('temperature-ressentie', { temperature: '-5', vent: '30' });
eq('windchill -5/30 ≈ -13', r4.headline.value.startsWith('-13') || r4.headline.value.startsWith('−13'), r4.headline.value);
const r4b: any = get('temperature-ressentie', { temperature: '15', vent: '30' });
eq('windchill 15°C non applicable', r4b.headline.value === 'Non applicable');
const r5: any = get('indice-chaleur', { temperature: '35', humidite: '60' });
eq('indice chaleur 35/60 ≈ 45', /^4[45]/.test(r5.headline.value), r5.headline.value);
const r6: any = get('point-de-rosee', { temperature: '25', humidite: '60' });
eq('point de rosée 25/60 ≈ 16,7', r6.headline.value === '16,7', r6.headline.value);
const r9: any = get('calcul-indemnisation-assurance', { dommages: '5000', franchise: '380', vetuste: '20', plafond: '' });
eq('indemnisation 3 620 €', r9.headline.value.replace(/\s/g, '') === '3620,00' || r9.headline.value.replace(/\s/g, '') === '3620', r9.headline.value);
const bad: any = get('degats-tempete', { rafale: '50', moyen: '80' });
eq('rafale < vent moyen rejetée', !!bad.errors?.rafale);
const bad2: any = get('mm-pluie-litres', { mm: '-1' });
eq('valeur négative rejetée', !!bad2.errors?.mm);

const paths = toolRegistry.map((t) => t.path);
eq('paths uniques', new Set(paths).size === paths.length);
eq('paths de la forme /thème/page', paths.every((p) => /^\/[a-z0-9-]+\/[a-z0-9-]+$/.test(p)), paths.join(','));
const RESERVED = ['admin', 'api', 'embed', 'outils', 'classements', 'confidentialite', 'attestation-meteo', 'sitemap.xml', 'robots.txt'];
eq('thèmes non réservés', paths.every((p) => !RESERVED.includes(p.split('/')[1])));

const cc: any = get('empreinte-carbone', { mode: 'car_moyenne', distance: '100', occupants: '1' });
eq('voiture moyenne 100 km = 25,6 kg', cc.headline.value === '25,6', cc.headline.value);
const cc2: any = get('empreinte-carbone', { mode: 'car_moyenne', distance: '100', occupants: '2' });
eq('voiture à 2 = 12,8 kg par personne', cc2.headline.value === '12,8', cc2.headline.value);
const cc3: any = get('empreinte-carbone', { mode: 'tgv', distance: '100', occupants: '1' });
eq('TGV 100 km ≈ 0,293 kg', cc3.headline.value === '0,293', cc3.headline.value);
const cc4: any = get('empreinte-carbone', { mode: 'tgv', distance: '100', occupants: '1', retour: true });
eq('aller-retour double', cc4.headline.value === '0,586', cc4.headline.value);
const cc5: any = get('empreinte-carbone', { mode: 'avion', distance: '600', occupants: '1', trainees: true });
eq('avion 600 km avec traînées = 135 kg (0,225)', cc5.headline.value === '135', cc5.headline.value);
const cc6: any = get('empreinte-carbone', { mode: 'avion', distance: '600', occupants: '1', trainees: false });
eq('avion 600 km sans traînées = 74,4 kg (0,124)', cc6.headline.value === '74,4', cc6.headline.value);
const cc7: any = get('empreinte-carbone', { mode: 'marche', distance: '5', occupants: '1' });
eq('marche = 0', cc7.headline.value === '0', cc7.headline.value);
const cc8: any = get('empreinte-carbone', { mode: 'car_moyenne', distance: '10', occupants: '1,5' });
eq('occupants non entier rejeté', !!cc8.errors?.occupants);

// --- Lot 2 : nouveaux outils ---
const A = (s: string, v: Record<string, string | boolean> = {}): any => get(s, v);
eq('pression 1013,25 hPa = 760 mmHg', A('pression-convertisseur', { valeur: '1013.25', unite: 'hpa' }).shareText.includes('760 mmHg'), A('pression-convertisseur', {}).shareText);
eq('pression 29,92 inHg ≈ 1013 hPa', /^1\s01[23]/g.test(A('pression-convertisseur', { valeur: '29.92', unite: 'inhg' }).headline.value), A('pression-convertisseur', { valeur: '29.92', unite: 'inhg' }).headline.value);
console.log('humidex 30/70 :', A('humidex', { temperature: '30', humidite: '70' }).headline.value, '(point de rosée', A('humidex', { temperature: '30', humidite: '70' }).metrics[0].value + ')');
eq('humidité absolue 20/50 ≈ 8,6', A('humidite-absolue', { temperature: '20', humidite: '50' }).headline.value.startsWith('8,6'), A('humidite-absolue', {}).headline.value);
eq('humidité absolue 20/100 ≈ 17,3', A('humidite-absolue', { temperature: '20', humidite: '100' }).headline.value.startsWith('17,'), A('humidite-absolue', { temperature: '20', humidite: '100' }).headline.value);
console.log('température humide 30/50 :', A('temperature-humide', { temperature: '30', humidite: '50' }).headline.value);
eq('intensité 15 mm / 30 min = 30 mm/h', A('intensite-pluie', { mm: '15', minutes: '30' }).headline.value === '30', A('intensite-pluie', {}).headline.value);
eq('neige 20 cm à 100 kg/m³ = 20 mm', A('neige-en-eau', { hauteur: '20', densite: '100' }).headline.value === '20', A('neige-en-eau', {}).headline.value);
eq('charge neige 30 cm à 200 = 60 kg/m²', A('charge-neige-toiture', { hauteur: '30', densite: '200', surface: '100' }).headline.value === '60', A('charge-neige-toiture', {}).headline.value);
eq('DJU 2/10 base 18 = 12', A('degres-jours', { tn: '2', tx: '10' }).headline.value === '12', A('degres-jours', {}).headline.value);
eq('DJU tn>=base = 0', A('degres-jours', { tn: '19', tx: '25' }).headline.value === '0', A('degres-jours', { tn: '19', tx: '25' }).headline.value);
eq('DJU tx<tn rejeté', !!A('degres-jours', { tn: '10', tx: '5' }).errors?.tx);
eq('récupération eau 57 600 L', A('recuperation-eau-pluie', {}).headline.value.replace(/\s/g, '') === '57600', A('recuperation-eau-pluie', {}).headline.value);
eq('citerne 150 L × 20 j = 3 000 L', A('volume-citerne', {}).headline.value.replace(/\s/g, '') === '3000', A('volume-citerne', {}).headline.value);
eq('kit 4 pers × 3 j = 24 L d’eau', A('kit-urgence', {}).headline.value === '24', A('kit-urgence', {}).headline.value);
eq('UV 7 = élevé', A('indice-uv', { uv: '7' }).level.label.includes('élevé'));
eq('gel: min 2°C ciel dégagé calme → sol −1', A('risque-gel', { tmin: '2', ciel: 'degage', vent: 'calme' }).headline.value === '-1' || A('risque-gel', { tmin: '2', ciel: 'degage', vent: 'calme' }).headline.value === '−1', A('risque-gel', { tmin: '2' }).headline.value);
eq('verglas −1°C chaussée humide = élevé', A('risque-verglas', { air: '-1', eau: 'humide' }).level.label.includes('élevé'));
// Soleil : Paris, solstice d'été 2026 (heure d'été) et de décembre (heure d'hiver)
const s1 = A('lever-coucher-soleil', { ville: 'paris', date: '2026-06-21' });
console.log('Paris 21/06/2026 :', s1.metrics.map((m: any) => m.value).join(' | '), '– durée', s1.headline.value);
const s2 = A('lever-coucher-soleil', { ville: 'paris', date: '2026-12-21' });
// ---------- Classements de stations ----------
{
  const iso = (s: string) => new Date(s).toISOString();
  // Été (UTC+2) : 8 h locales = 06 UTC ; hiver (UTC+1) : 07 UTC.
  eq('8 h Paris en été = 06 UTC', new Date(R.parisToUtc(2026, 7, 15, 8)).toISOString() === '2026-07-15T06:00:00.000Z');
  eq('8 h Paris en hiver = 07 UTC', new Date(R.parisToUtc(2026, 1, 15, 8)).toISOString() === '2026-01-15T07:00:00.000Z');
  const now = Date.parse('2026-07-15T13:00:00Z'); // 15 h locales
  const w = R.windows(now);
  eq('TX prov. : 15/07 06 UTC → 16/07 06 UTC', new Date(w.txProv.start).toISOString() === '2026-07-15T06:00:00.000Z' && new Date(w.txProv.end).toISOString() === '2026-07-16T06:00:00.000Z' && !w.txProv.final);
  eq('TX finale : veille, close', new Date(w.txFin.start).toISOString() === '2026-07-14T06:00:00.000Z' && w.txFin.final);
  eq('TN prov. à 15 h : nuit 14/07 20 h → 15/07 8 h (close)', new Date(w.tnProv.start).toISOString() === '2026-07-14T18:00:00.000Z' && new Date(w.tnProv.end).toISOString() === '2026-07-15T06:00:00.000Z' && w.tnProv.final);
  const w2 = R.windows(Date.parse('2026-07-15T21:00:00Z')); // 23 h locales
  eq('TN prov. à 23 h : nuit en cours', new Date(w2.tnProv.start).toISOString() === '2026-07-15T18:00:00.000Z' && !w2.tnProv.final);
  eq('TN finale à 23 h : nuit précédente', new Date(w2.tnFin.start).toISOString() === '2026-07-14T18:00:00.000Z');
  const w3 = R.windows(Date.parse('2026-10-25T12:00:00Z')); // jour du passage à l'heure d'hiver
  eq('TX finale sur 25 h le jour du changement d’heure', w3.txFin.end - w3.txFin.start === 25 * 3600_000 && w3.txProv.end - w3.txProv.start === 24 * 3600_000);

  const obs = Array.from({ length: 30 }, (_, i) => {
    const t = Date.parse('2026-07-14T08:00:00Z') + i * 3600_000;
    return { time: iso(new Date(t).toISOString()), t: 20 + i / 2, tx: 20.5 + i / 2, tn: 19.5 + i / 2, rr1: 1, td: 18, ff: 10 };
  });
  const mx = R.aggMax(obs, w.txProv, now)!;
  eq('TX = max des tx horaires de la fenêtre (13 UTC → 20,5 + 29/2 = 35)', mx.value === 35 && mx.n === 7 && mx.expected === 7, JSON.stringify(mx));
  const rr = R.aggSum(obs, { start: now - 24 * 3600_000, end: now }, 'rr1', now)!;
  eq('pluie 24 h = 24 mm', rr.value === 24 && rr.n === 24);
  const rr72 = R.aggSum(obs, { start: now - 72 * 3600_000, end: now }, 'rr1', now)!;
  eq('pluie 72 h incomplète signalée (30/72 h)', rr72.value === 30 && rr72.n === 30 && rr72.expected === 72);
  eq('humidex classes', R.humidexBand(25).label === 'Sensation de bien-être' && R.humidexBand(46).label === 'Danger' && R.humidexBand(54).label === 'Coup de chaleur imminent');
  eq('windchill classes', R.windchillBand(-30).label.includes('modéré') && R.windchillBand(-56).label.includes('extrême') && R.windchillBand(-5).label === 'Faible risque de gelures');
  eq('windchill : −5°C / 30 km/h ≈ −13 ; vent faible = température ; plafonné à la température', Math.round(R.windchillOf(-5, 30)!) === -13 && R.windchillOf(15, 3) === 15 && R.windchillOf(25, 20)! <= 25);
  eq('couleurs : humidex 42 orange, windchill −45 bleu', R.humidexBand(42).bg === '#ff8c00' && R.windchillBand(-45).bg === '#0000ff');

  const st = (id: string, dept: string, alt: number, kind: 'principale' | 'secondaire' = 'principale') => ({ id, name: id, dept, alt, kind });
  const stations = [st('A', '13', 5), st('B', '84', 900), st('C', '13', 50, 'secondaire')];
  const o = (v: number) => [{ time: '2026-07-15T12:00:00.000Z', tx: v, t: v }, { time: '2026-07-15T13:00:00.000Z', tx: v, t: v }];
  const data = { A: o(38), B: o(40), C: o(41) };
  const rec = { A: { monthly: { '7': { tx: { v: 37.9, d: '2019-07-12' } } }, absolute: { tx: { v: 44, d: '2019-06-28' } } } };
  const tx = R.getRanking('tx-prov');
  const rows = R.buildRanking(tx, stations, data, now, { secondaires: false, amateurs: false, byDept: false }, rec);
  eq('classement TX : secondaires exclues, tri décroissant', rows.map((r) => r.station.id).join() === 'B,A');
  eq('record mensuel battu détecté', rows[1].beaten === 'month');
  eq('altitude max. filtre', R.buildRanking(tx, stations, data, now, { maxAlt: 500, secondaires: true, amateurs: false, byDept: false }).map((r) => r.station.id).join() === 'C,A');
  eq('tri par département, rang par département', R.buildRanking(tx, stations, data, now, { secondaires: true, amateurs: false, byDept: true }).map((r) => `${r.station.dept}:${r.rank}`).join() === '13:1,13:2,84:1');
  eq('TN : tri croissant', R.buildRanking(R.getRanking('tn-0618'), stations, data, now, { secondaires: true, amateurs: false, byDept: false })[0].station.id === 'A');

  // Vent, pression, évolution, régions, normales
  const ob2 = Array.from({ length: 25 }, (_, i) => ({ time: new Date(now - (24 - i) * 3600_000).toISOString(), t: 10 + i, fxi: i === 5 ? 90 : 20, ff: 15, pmer: 1000 + i, u: 80, vv: 3000, snow: 0 }));
  const d2 = { A: ob2 };
  const one = (id: string, f = {}) => R.buildRanking(R.getRanking(id), [st('A', '13', 5)], d2, now, { secondaires: false, amateurs: false, byDept: false, ...f }, { A: { normals: { '7': { tx: 30, tn: 18 } }, monthly: { '7': { tx: { v: 40, d: '2019-07-12' } } } } })[0];
  eq('vent max 24 h = 90 km/h', one('fxi24')?.value === 90);
  eq('vent moy 24 h repli sur fxy', R.buildRanking(R.getRanking('fxi24'), [st('A', '13', 5)], { A: [{ time: new Date(now).toISOString(), fxy: 55 }] }, now, { secondaires: false, amateurs: false, byDept: false })[0]?.value === 55);
  eq('variation de pression 3 h = +3 hPa, pression actuelle 1024', one('dp3')?.value === 3 && one('dp24')?.value === 24 && one('dp3')?.pmer === 1024);
  eq('visibilité en km', one('vv')?.value === 3);
  eq('neige nulle non classée', one('snow') === undefined);
  const ev = one('tx-prov', { evo: true });
  eq('évolution T 1 h = +1, 24 h = +24', ev?.evo1 === 1 && ev?.evo24 === 24, JSON.stringify(ev));
  eq('filtre département', one('ff', { dept: '13' })?.station.id === 'A' && one('ff', { dept: '29' }) === undefined);
  eq('région PACA pour les Bouches-du-Rhône', one('ff')?.region === 'Provence-Alpes-Côte d’Azur' && one('ff', { region: 'bre' }) === undefined);
  eq('écart à la normale TX 24 h glissantes = 34 − 30', one('n-tx24')?.value === 4);
  eq('écart au record mensuel TX (TX finale 27 − 40)', one('e-recm-tx')?.value === -13, String(one('e-recm-tx')?.value));

  // Normales et records du dépôt climato (fiche Météo-France de Marignane)
  const cl = fromClimato(marignane as never)!;
  eq('climato : normale TX janvier Marignane = 11,8°C', cl.normals?.['1']?.tx === 11.8);
  eq('climato : normales de pluie (47,1 mm) et d’ensoleillement (147,9 h) en janvier', cl.normals?.['1']?.rr === 47.1 && cl.normals?.['1']?.insol === 147.9);
  eq('climato : record TX janvier 19,9°C le 2024-01-24', cl.monthly?.['1']?.tx?.v === 19.9 && cl.monthly?.['1']?.tx?.d === '2024-01-24');
  eq('climato : record absolu TX = 40,5°C, TN = −16,8°C (1956)', cl.absolute?.tx?.v === 40.5 && cl.absolute?.tn?.v === -16.8 && cl.absolute?.tn?.d.startsWith('1956'), JSON.stringify(cl.absolute));

  // Rafales SYNOP (extrait réel des colonnes de l'archive OMM)
  const csvS = 'lat;lon;geo_id_wmo;validity_time;ff;raf10;rafper;per\n48.444;-4.412;7110;2026-09-26T18:00:00Z;8;15.2;21.0;-360\n48.444;-4.412;7110;2026-09-26T21:00:00Z;6;9.0;;-10\n48.444;-4.412;7110;2026-09-20T21:00:00Z;6;30;30;-10';
  const gs = parseSynop(csvS, Date.parse('2026-09-24T00:00:00Z'));
  eq('SYNOP : rafper 21 m/s = 76 km/h, raf10 seul pris en compte, vieux message ignoré', gs.length === 2 && gs[0].gust === 76 && gs[1].gust === 32 && gs[0].wmo === '07110', JSON.stringify(gs));
  const mt = matchStations(gs, [{ id: '29075001', name: 'BREST-GUIPAVAS', dept: '29', lat: 48.4445, lon: -4.4118, kind: 'principale' }, { id: '29000000', name: 'LOIN', dept: '29', lat: 48.6, lon: -4.4, kind: 'principale' }]);
  eq('SYNOP : rattachement à la station Météo-France la plus proche (≤ 3 km)', mt.get('07110') === '29075001' && mt.size === 1);
  const sEndT = Date.parse('2026-09-26T21:00:00Z');
  const rafRow = R.buildRanking(R.getRanking('raf24'), [st('B', '29', 94)], { B: [{ time: '2026-09-26T18:00:00.000Z', gust: 76 }, { time: '2026-09-26T21:00:00.000Z', gust: 32 }] }, sEndT + 86400_000, { secondaires: false, amateurs: false, byDept: false })[0];
  eq('rafales 24 h comptées depuis le dernier message SYNOP', rafRow?.value === 76);

  // Paquet 6 min v2 : rafales raf10 (extrait réel de Boulogne-sur-Mer, 27/09/2026)
  const s6 = MF.parseSixRow({ geo_id_insee: '62160001', validity_time: '2026-09-27T20:18:00Z', t: 291.85, td: 289.45, u: 86, ff: 5.2, raf10: 8.3, pmer: 101610 })!;
  eq('paquet 6 min v2 : raf10 8,3 m/s = 29,9 km/h, T 18,7°C', s6.obs.raf === 29.9 && s6.obs.t === 18.7 && s6.obs.pmer === 1016.1, JSON.stringify(s6));
  const dir6 = (dd: unknown) => MF.parseSixRow({ geo_id_insee: '62160001', validity_time: '2026-09-27T20:18:00Z', t: 291.85, ff: 5.2, dd })!.obs.dd;
  eq('direction du vent : degrés conservés, 360 = nord, 990 (variable) et vide = inconnue', dir6(320) === 320 && dir6(360) === 0 && dir6('45') === 45 && dir6(990) === undefined && dir6(undefined) === undefined && dir6(-1) === undefined);
  eq('échéance 6 min au format API', MF.sixDate(Date.parse('2026-09-27T20:21:30Z')) === '2026-09-27T20:18:00Z');
  const nowSix = Date.now();
  const sixList = [0, 1, 2, 12].map((k) => ({ time: new Date(nowSix - k * 360_000).toISOString(), t: 18 + k, raf: 20 + k * 3 })).reverse();
  const r6 = (id: string, extra = {}) => R.buildRanking(R.getRanking(id), [st('C', '62', 5)], {}, nowSix, { secondaires: false, amateurs: false, byDept: false }, {}, extra)[0];
  eq('rafales 1 h = max des relevés de l’heure (le relevé d’il y a 72 min exclu)', r6('raf1', { six: { C: sixList } })?.value === 26);
  eq('température du moment = relevé 6 min', r6('t', { six: { C: sixList } })?.value === 18);
  eq('rafales 24 h depuis le cumul horaire 6 min', r6('raf24', { rafH: { C: { [new Date(nowSix - 3600_000).toISOString()]: 88, [new Date(nowSix - 30 * 3600_000).toISOString()]: 120 } } })?.value === 88);

  const p = MF.parsePaquetRow({ geo_id_insee: '13054001', validity_time: '2026-07-15T13:00:00Z', t_10: 295.15, t_100: 291.65, t: 308.15, td: 290.15, tx: 309.05, tn: 307.15, ff: 5, pmer: 101520, rr1: 0.4, insolh: 60 })!;
  eq('paquet MF : K → °C, m/s → km/h, Pa → hPa', p.obs.t === 35 && p.obs.tx === 35.9 && p.obs.ff === 18 && p.obs.pmer === 1015.2 && p.obs.insol === 60 && p.obs.t10 === 22 && p.obs.t100 === 18.5, JSON.stringify(p));
  eq('paquet horaire : direction du vent moyen (dd)', MF.parsePaquetRow({ geo_id_insee: '13054001', validity_time: '2026-07-15T13:00:00Z', ff: 5, dd: 290 })!.obs.dd === 290);
  eq('id-departement sans zéro initial, Corse = 20', MF.deptParam('01') === '1' && MF.deptParam('20') === '20' && MF.DEPARTEMENTS.length === 95 && MF.DEPARTEMENTS.includes('20'));
  const csv = 'Id_station;Id_omm;Nom_usuel;Latitude;Longitude;Altitude;Date_ouverture;Pack\n13054001;07650;MARIGNANE;43.44;5.22;9;1920-01-01;RADOME\n13001009;;AIX;43.5;5.4;173;1990-05-01;ETENDU\n99999999;;HORS;0;0;0;;RADOME';
  const sl = MF.parseStationsCsv(csv, (id) => (id.startsWith('13') ? '13' : undefined));
  eq('liste stations : Pack ETENDU = secondaire, date d’ouverture', sl.length === 2 && sl[1].kind === 'secondaire' && sl[0].opened === '1920-01-01' && sl[0].alt === 9);
}

// Fronts : pas de petits bouts d'un autre type au milieu d'une ligne (50 km entre deux points).
{
  const pas50 = (n: number) => Array(n - 1).fill(50);
  const f = 'froid', c = 'chaud', st = 'stationnaire';
  const r1 = regrouperMorceaux([f, f, f, f, f, f, f, st, st, f, f, f, f, f, f, f], pas50(16), 250);
  eq('fronts : 100 km de stationnaire au milieu d’un front froid = froid', r1.every((x) => x === f), r1.join());
  const r2 = regrouperMorceaux([f, f, f, f, f, f, f, f, c, c, c, c, c, c, c, c], pas50(16), 250);
  eq('fronts : deux morceaux de 350-400 km gardés', r2.slice(0, 8).every((x) => x === f) && r2.slice(8).every((x) => x === c), r2.join());
  const r3 = regrouperMorceaux([c, c, c, f, f, f, f, f, f, f, f, f, f, st, st, st], pas50(16), 250);
  eq('fronts : bouts courts aux extrémités absorbés', r3.every((x) => x === f), r3.join());
  const r4 = regrouperMorceaux([true, false, false, false], pas50(4), 250);
  eq('fronts : ligne plus courte que le minimum = un seul type', new Set(r4).size === 1, r4.join());
}

// Classement des températures : stations jusqu'à 500 m (les sommets en sont écartés), altitude inconnue ou 500 m pile gardées.
{
  const st = [
    { nom: 'AIGUILLE DU MIDI', alt: 3842 as number | null, valeur: -10.4 },
    { nom: 'LE FRASNOIS', alt: 900 as number | null, valeur: -8.1 },
    { nom: 'ABBEVILLE', alt: 69 as number | null, valeur: -3.2 },
    { nom: 'SANS ALTITUDE', alt: null as number | null, valeur: -2.1 },
    { nom: 'PILE 500 M', alt: 500 as number | null, valeur: -1 },
  ];
  const noms = (l: typeof st) => l.map((x) => x.nom).join();
  eq('altitude : 500 m = plaine, altitude inconnue et 500 m pile gardées', noms(sousPlafondAltitude(st, 500)) === 'ABBEVILLE,SANS ALTITUDE,PILE 500 M', noms(sousPlafondAltitude(st, 500)));
  eq('altitude : 1 000 m garde Le Frasnois, pas l’Aiguille du Midi', noms(sousPlafondAltitude(st, 1000)) === 'LE FRASNOIS,ABBEVILLE,SANS ALTITUDE,PILE 500 M', noms(sousPlafondAltitude(st, 1000)));
  eq('altitude : 0 ou absent = toutes les stations', sousPlafondAltitude(st, 0).length === 5 && sousPlafondAltitude(st).length === 5);
  eq('altitude : zone sans station sous le plafond = classement gardé', sousPlafondAltitude(st.slice(0, 2), 500).length === 2);
}

// Pluie de la commune la plus arrosée du département (cartes de pluie de la France) : vraies journées de 24 h, fenêtres glissantes, couverture.
{
  // AROME de 12 h UTC : échéances horaires du 14/11 12 h UTC au 16/11 12 h UTC (49 échéances).
  const t = Array.from({ length: 49 }, (_, i) => new Date(Date.parse('2026-11-14T12:00:00Z') + i * 3_600_000).toISOString().replace('.000Z', 'Z'));
  const serie = (valeurs: Record<string, number>) => t.map((x) => valeurs[x] ?? 0);
  // Point A : 5 mm à l'échéance de 22 h UTC (cumul de 22 h à 23 h à Paris) et 10 mm à celle de 23 h UTC (23 h à minuit à Paris : dernière heure du 14, datée 0 h le 15).
  const A = serie({ '2026-11-14T22:00:00Z': 5, '2026-11-14T23:00:00Z': 10, '2026-11-15T01:00:00Z': 2 });
  const B = serie({ '2026-11-14T13:00:00Z': 1, '2026-11-14T14:00:00Z': 1, '2026-11-14T15:00:00Z': 1, '2026-11-14T16:00:00Z': 1, '2026-11-15T10:00:00Z': 30 });
  const C: (number | null)[] = t.map(() => null);
  const maintenant = Date.parse('2026-11-14T17:00:00Z');
  const r = pluiesMaximales({ t, pluie: [A, B, C] }, '2026-11-14', '2026-11-15', maintenant);
  // L'échéance de 23 h UTC (minuit à Paris) est la pluie de l'heure qui précède : elle compte pour le 14, pas pour le 15.
  eq('pluie max : journée du 14 = 15 mm (l’échéance de minuit compte pour le jour qui finit)', r.pluieJourneeMax === 15, String(r.pluieJourneeMax));
  eq('pluie max : journée du 15 = 30 mm (la commune B)', pluiesMaximales({ t, pluie: [A, B, C] }, '2026-11-15', undefined, maintenant).pluieJourneeMax === 30);
  eq('pluie max : 24 h glissantes = 30 mm', r.pluie24hMax === 30, String(r.pluie24hMax));
  eq('pluie max : jusqu’à la fin du run = 30 mm', r.pluieRun === 30, String(r.pluieRun));
  eq('pluie max : période du 14 au 15 = 34 mm', r.pluiePeriodeMax === 34, String(r.pluiePeriodeMax));
  eq('pluie max : jour hors échéance = null', pluiesMaximales({ t, pluie: [A, B, C] }, '2026-11-17', undefined, maintenant).pluieJourneeMax === null);
  eq('pluie max : 3 jours non couverts à 85 % = null', r.pluie3jMax === null);
  eq('pluie max : sans point = null', pluiesMaximales({ t, pluie: [] }, '2026-11-14', undefined, maintenant).pluieJourneeMax === null);
  // Période jusqu'à la fin du modèle : AROME (49 échéances, 48 h) ne couvre que 13 h du dernier jour (lundi 16) ; la période s'arrête à sa dernière échéance.
  eq('pluie max : période du 14 au 16 jusqu’à la fin du modèle = 34 mm', pluiesMaximales({ t, pluie: [A, B, C] }, '2026-11-14', '2026-11-16', maintenant).pluiePeriodeMax === 34);
  const complete = (rafale: number[], pluieSerie: number[], ts = t) => ({ t: ts, temp: ts.map(() => 5), pluie: pluieSerie, nuages: ts.map(() => 50), direction: ts.map(() => 270), vent: ts.map(() => 40), rafale, orage: ts.map(() => 0), neige: ts.map(() => 0), visibilite: ts.map(() => 10) });
  const rafales = t.map((x) => (x === '2026-11-16T10:00:00Z' ? 110 : 50));
  const arome = pointDepuisSerie('30', 'Gard', complete(rafales, serie({ '2026-11-15T10:00:00Z': 30 })), '2026-11-14', '2026-11-16');
  eq('période AROME du 14 au 16 : rafale de lundi matin prise en compte (110)', arome.rafalePeriode === 110, String(arome.rafalePeriode));
  eq('période AROME du 14 au 16 : pluie cumulée jusqu’à la fin du modèle (30 mm)', arome.pluiePeriode === 30, String(arome.pluiePeriode));
  eq('période AROME : fin = dernière échéance (lundi 16, 12 h UTC)', arome.finPeriode === '2026-11-16T12:00:00.000Z', String(arome.finPeriode));
  // Modèle à longue échéance (96 h) : la couverture minimale de 85 % reste exigée (pas de période tronquée).
  const t96 = Array.from({ length: 97 }, (_, i) => new Date(Date.parse('2026-11-14T00:00:00Z') + i * 3_600_000).toISOString().replace('.000Z', 'Z'));
  const longue = pointDepuisSerie('30', 'Gard', complete(t96.map(() => 60), t96.map(() => 0), t96), '2026-11-14', '2026-11-23');
  eq('période longue non couverte à 85 % = null (inchangé)', longue.rafalePeriode === null && longue.pluiePeriode === null, `${longue.rafalePeriode} / ${longue.pluiePeriode}`);
}

console.log('Paris 21/12/2026 :', s2.metrics.map((m: any) => m.value).join(' | '), '– durée', s2.headline.value);
eq('Paris 21 juin : lever 05 h 4x / coucher 21 h 5x', /^05 h 4/.test(s1.metrics[0].value) && /^21 h 5/.test(s1.metrics[2].value), s1.metrics.map((m: any) => m.value).join());
eq('Paris 21 juin : durée = 16 h 11', /^16 h 11/.test(s1.headline.value), s1.headline.value);
eq('Paris 21 déc. : lever 08 h 4x / coucher 16 h 5x', /^08 h 4/.test(s2.metrics[0].value) && /^16 h 5/.test(s2.metrics[2].value), s2.metrics.map((m: any) => m.value).join());

// Affiche des températures : typographie, titres proposés, contrôle qualité.
{
  const NB = String.fromCharCode(160);
  eq('typographie : apostrophe courbe, °C collé au nombre', typographieFr("Jusqu'à 18°C à l'Aigle") === `Jusqu’à 18°C à l’Aigle`, typographieFr("Jusqu'à 18°C à l'Aigle"));
  eq('typographie : vrai signe moins et heures sans espace (15h42)', typographieFr('-2,7°C à 15 h 42') === '−2,7°C à 15h42', typographieFr('-2,7°C à 15 h 42'));
  eq('typographie : crochets conservés', typographieFr('Plus de [18°C] d\'écart') === `Plus de [18°C] d’écart`);
  eq('mots du titre : « Plus de [18°C] d’écart » = 4', compterMots('Plus de [18°C] d’écart') === 4, String(compterMots('Plus de [18°C] d’écart')));
  const mk = (id: string, nom: string, dep: string, v: number, alt = 100) => ({ id, nom, dep, lat: 46, lon: 2, alt, v, h: '2026-12-09T14:00:00.000Z', exacte: false });
  const stations = [
    mk('1', 'CHICHILIANNE', '38', -2.7, 984), mk('2', 'SERVOZ', '74', -1.3), mk('3', 'ALISTRO', '2B', 16.1), mk('4', 'CANNES', '06', 15.2),
    mk('5', 'LE MANS', '72', 9.4), mk('6', 'LES ARCS', '83', 12.3), mk('7', 'MONT BLANC', '74', -12.4, 3000),
  ];
  const jusqua = '2026-12-09T14:42:00.000Z';
  const p = propositionsTitres({ mode: 'direct', jour: 0, stations, altMax: 1000, complete: false, jusqua })!;
  eq('titre direct : écart de plus de 18°C (sommet à 3 000 m écarté)', p.presse.titre.includes('Plus de [18°C]'), p.presse.titre);
  eq('titre direct : département du lieu en sous-titre', p.presse.sous.includes('Chichilianne (Isère)') && p.presse.sous.includes('Alistro (Haute-Corse)'), p.presse.sous);
  eq('titre par défaut : « observées » et les deux extrêmes', p.choix === 'observees' && p.observees.titre === 'Températures observées\nLe plus froid : [−2,7°C] à Chichilianne (Isère)\nLe plus doux : [16,1°C] à Alistro (Haute-Corse)', JSON.stringify(p.observees.titre));
  eq('titre par défaut : accepté par le contrôle, sans point perdu sur la longueur', noter(verifierTextes({ titre: p.observees.titre, sous: '', pied: 'Source : Météo-France ; couleurs interpolées', legende: '', stations, altMax: 1000, mode: 'direct', jour: 0, complete: false, jusqua, saisiAMain: false })).verifications.every((v) => v.obtenus === v.points));
  eq('titres : de 5 à 12 mots', [p.presse, p.reseaux, p.institutionnel].every((x) => compterMots(x.titre) >= 5 && compterMots(x.titre) <= 12), [p.presse, p.reseaux, p.institutionnel].map((x) => compterMots(x.titre)).join());
  const pm = propositionsTitres({ mode: 'maxi', jour: 0, stations, altMax: 1000, complete: false, jusqua })!;
  eq('titre maxi sans gel : lieu avec contraction (« aux Arcs » possible, ici à Alistro/Cannes)', pm.presse.titre.startsWith('Jusqu’à [16,1') && pm.presse.titre.includes('à Alistro'), pm.presse.titre);
  const ctrl = (titre: string, sous = 'Extrêmes : −2,7°C à Chichilianne (Isère)') => verifierTextes({ titre, sous, pied: 'Source : Météo-France ; couleurs interpolées', legende: '', stations, altMax: 1000, mode: 'direct', jour: 0, complete: false, jusqua, saisiAMain: false });
  eq('contrôle : texte proposé accepté', noter(ctrl(p.presse.titre, p.presse.sous)).bloquants.length === 0, JSON.stringify(noter(ctrl(p.presse.titre, p.presse.sous)).bloquants));
  eq('contrôle : valeur inventée bloquée', noter(ctrl('Jusqu’à [25°C] à Cannes')).bloquants.length === 1);
  eq('contrôle : « record » bloqué', noter(ctrl('Record de [16,1°C] à Alistro ce soir')).bloquants.length >= 1);
  eq('contrôle : nombre de stations faux bloqué', noter(ctrl('[9 stations] sous 0°C ce soir en France')).bloquants.length === 1);
  const donnees = (jusquaIso: string, n = 1500) => noter(verifierDonnees({ mode: 'direct', jour: 0, complete: false, jusqua: jusquaIso, debut: '2026-12-09T00:00:00.000Z', nStations: n, maintenant: Date.parse('2026-12-09T14:50:00.000Z') }));
  eq('données : relevés de 8 min acceptés', donnees(jusqua).bloquants.length === 0);
  eq('données : relevés de plus de 3 h bloqués', donnees('2026-12-09T10:00:00.000Z').bloquants.length === 1);
  eq('données : moins de 50 stations bloqué', donnees(jusqua, 20).bloquants.length === 1);


  eq('noms de stations : « PTE DU RAZ » → Pointe du Raz', nomPropre('PTE DU RAZ') === 'Pointe du Raz', nomPropre('PTE DU RAZ'));
  eq('noms de stations : « LA MURE- RADOME » → La Mure-Radôme', nomPropre('LA MURE- RADOME') === 'La Mure-Radôme', nomPropre('LA MURE- RADOME'));
  eq('noms de stations : « BALAN_AERO » → Balan Aéro', nomPropre('BALAN_AERO') === 'Balan Aéro', nomPropre('BALAN_AERO'));
  eq('noms de stations : « ST-MARTIN-DE-LA-PORTE » inchangé', nomPropre('ST-MARTIN-DE-LA-PORTE') === 'Saint-Martin-de-la-Porte', nomPropre('ST-MARTIN-DE-LA-PORTE'));
  // Mesures aberrantes : un capteur à 42,5°C au milieu de stations à 5°C est écarté ; un vrai froid de vallée et une station isolée, non.
  {
    const grille = Array.from({ length: 36 }, (_, i) => ({ lat: 44 + (i % 6) * 0.1, lon: 1 + Math.floor(i / 6) * 0.1, alt: 200, v: 5 + (i % 3) * 0.4 }));
    const avec = [...grille, { lat: 44.25, lon: 1.25, alt: 235, v: 42.5 }];
    const a = mesuresAberrantes(avec);
    eq('valeurs aberrantes : 42,5°C entre des stations à 5°C écarté', a.size === 1 && a.has(avec.length - 1), JSON.stringify([...a]));
    eq('valeurs aberrantes : aucune sur des relevés cohérents', mesuresAberrantes(grille).size === 0);
    const vallee = [...grille, { lat: 44.25, lon: 1.25, alt: 150, v: -3 }];
    eq('valeurs aberrantes : froid de vallée de 8°C conservé', mesuresAberrantes(vallee).size === 0, JSON.stringify([...mesuresAberrantes(vallee)]));
    eq('valeurs aberrantes : station isolée jamais écartée', mesuresAberrantes([{ lat: 42, lon: 9, alt: 10, v: 30 }, ...grille]).size === 0);
  }
  // Narration de la vidéo : jamais de parenthèse, le texte reste une phrase propre.
  {
    eq('narration : numéro de département retiré', sansParentheses('Dans les Pyrénées-Orientales (66), il fait doux.') === 'Dans les Pyrénées-Orientales, il fait doux.', sansParentheses('Dans les Pyrénées-Orientales (66), il fait doux.'));
    eq('narration : précision fondue dans la phrase', sansParentheses('Perpignan (ciel dégagé) monte à 21 degrés.') === 'Perpignan, ciel dégagé, monte à 21 degrés.', sansParentheses('Perpignan (ciel dégagé) monte à 21 degrés.'));
    eq('narration : précision en fin de phrase', sansParentheses('Un beau soleil à Perpignan (ciel dégagé).') === 'Un beau soleil à Perpignan, ciel dégagé.', sansParentheses('Un beau soleil à Perpignan (ciel dégagé).'));
    eq('narration : aucune parenthèse ni crochet restant', !/[()[\]]/.test(nettoyerNarration('A (b (c)) d [e] 😀 f (12).')), nettoyerNarration('A (b (c)) d [e] 😀 f (12).'));
    eq('narration : format accepté par la demande', lireDemandeTexte({ format: 'narration', carte: { rubriques: [{ nom: 'Rafales', unite: 'km/h', sens: 'plus hautes', classement: [{ lieu: 'Perpignan', valeur: 70 }] }] } })?.format === 'narration');
  }
  // Formats d'export communs : tailles exactes, presse imprimée à 300 dpi.
  {
    const t = (id: Parameters<typeof tailleExport>[0]) => tailleExport(id);
    eq('formats : 4:5 = 1080 × 1350', t('4x5').largeur === 1080 && t('4x5').hauteur === 1350 && !t('4x5').dpi);
    eq('formats : 16:9 = 1920 × 1080', t('16x9').largeur === 1920 && t('16x9').hauteur === 1080);
    eq('formats : 9:16 = 1080 × 1920', t('9x16').largeur === 1080 && t('9x16').hauteur === 1920);
    eq('formats : presse imprimée 15 cm = 1772 × 2215 à 300 dpi', t('print').largeur === 1772 && t('print').hauteur === 2215 && t('print').dpi === 300, JSON.stringify(t('print')));
    eq('formats : presse imprimée 21 cm = 2480 px de large', tailleExport('print', 21).largeur === 2480, String(tailleExport('print', 21).largeur));
    eq('formats : largeur d’impression bornée (1 cm → 5 cm, 500 cm → 40 cm)', largeurImpressionValide(1) === 5 && largeurImpressionValide(500) === 40 && largeurImpressionValide(NaN) === 15);
    eq('formats : libellé de la presse imprimée', libelleTaille('print', 15.5) === '15,5 cm de large · 1831 × 2289 px, 300 dpi', libelleTaille('print', 15.5));
    eq('formats : suffixe de fichier', suffixeFichier('9x16') === '9x16' && suffixeFichier('print', 15.5) === 'presse-15,5cm');
    const c = tailleCanevas('print', 15);
    eq('formats : canevas de la presse imprimée = dessin 1080 × 1350 agrandi de ×1,64', c.l === 1080 && c.h === 1350 && Math.abs(c.echelle - 1772 / 1080) < 1e-9 && c.dpi === 300);
    eq('formats : canevas numérique à l’échelle 1', tailleCanevas('16x9').l === 1920 && tailleCanevas('16x9').echelle === 1);
  }
}
{
  // Météo de la semaine : rafales de 8 h à 20 h, heure de Paris (UTC+1 en hiver) ; la nuit et les valeurs absurdes sont écartées.
  const vent = { t: ['2026-12-23T06:00:00Z', '2026-12-23T07:00:00Z', '2026-12-23T12:00:00Z', '2026-12-23T15:00:00Z', '2026-12-23T19:00:00Z', '2026-12-23T20:00:00Z', '2026-12-24T12:00:00Z'], rafale: [110, 50, 400, null, 72, 95, 130], direction: [1, 2, 3, 4, 310, 6, 7] };
  const r = rafaleDeJour(vent, '2026-12-23');
  eq('rafales de la semaine : 8 h à 20 h seulement', r.rafale === 72 && r.direction === 310, JSON.stringify(r));
  eq('rafales de la semaine : jour sans donnée', rafaleDeJour(vent, '2026-12-26').rafale === null);
}
process.exit(fail ? 1 : 0);
