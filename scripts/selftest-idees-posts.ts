import assert from 'node:assert/strict';
import { duelDuJour, ideesDuJour, lireMonde, lireVeille, nomAerodrome, pays, programme, raccourcir, type EntreesIdees, type Monde } from '../src/lib/carte-meteo/idees-posts';
import { lieu66, type Journee66, type Station66 } from '../src/lib/carte-meteo/le66';
import { ficheDuel, scoreDuel, type Histo66 } from '../src/lib/carte-meteo/le66-suite';
import { lireVigilance, vigilance66 } from '../src/lib/carte-meteo/vigilance-officielle';

const T = Date.parse('2026-12-27T11:00:00Z');
const vide: EntreesIdees = { jour: '2026-12-27', hier66: null, direct66: null, histo: null, presse: null, monde: null, veille: null, vigilance: null };

// Sans aucune donnée : seulement les questions, qui n'affirment rien ; pas celle du 66, car la vigilance est illisible.
const seules = ideesDuJour(vide);
assert.deepEqual(seules.map((i) => i.format), ['Question', 'Question']);
assert.ok(!seules.some((i) => i.zone === '66'));

// Vigilance : l'orange fait une alerte et retire la question du 66 ; le jaune non ; un vieux bulletin ou un créneau passé est ignoré.
const vigi = (color_id: number, end = '2026-12-28T05:00:00Z', maj = '2026-12-27T05:00:00Z') => ({ carte: { product: { update_time: maj, periods: [{ timelaps: { domain_ids: [{ domain_id: '66', phenomenon_items: [{ phenomenon_id: '1', timelaps_items: [{ begin_time: '2026-12-27T14:00:00Z', end_time: end, color_id }] }] }, { domain_id: 'FRA', phenomenon_items: [] }] } }] } } });
const orange = ideesDuJour({ ...vide, vigilance: lireVigilance(vigi(3), T) });
assert.equal(orange[0].format, 'Alerte');
assert.equal(orange[0].titre.replace(/\s/g, ' '), 'Vigilance orange vent violent dans les Pyrénées-Orientales');
assert.match(orange[0].texte, /Du dimanche 27, 15h, au lundi 28 décembre, 6h au moins/);
assert.ok(!orange.some((i) => i.zone === '66' && i.format === 'Question'));
assert.ok(!ideesDuJour({ ...vide, vigilance: lireVigilance(vigi(2), T) }).some((i) => i.format === 'Alerte'));
assert.equal(lireVigilance(vigi(3, undefined, '2026-12-26T05:00:00Z'), T), null);
assert.equal(lireVigilance(vigi(3, '2026-12-27T10:00:00Z'), T)!.deps.length, 0);
assert.equal(lireVigilance(null, T), null);
// Littoral, bulletin sans le 66, trou entre deux créneaux, et affiches.
const bulletin = (domain_ids: unknown[]) => ({ carte: { product: { update_time: '2026-12-27T05:00:00Z', periods: [{ begin_validity_time: '2026-12-27T05:00:00Z', end_validity_time: '2026-12-27T23:00:00Z', timelaps: { domain_ids } }] } } });
const cr = (a: number, b: number, color_id: number) => ({ begin_time: `2026-12-27T${String(a).padStart(2, '0')}:00:00Z`, end_time: `2026-12-27T${b}:00:00Z`, color_id });
const vent = { domain_id: '66', phenomenon_items: [{ phenomenon_id: '1', timelaps_items: [cr(5, 13, 1), cr(13, 15, 2), cr(15, 17, 1), cr(17, 23, 2)] }] };
const cote = { domain_id: '6610', phenomenon_items: [{ phenomenon_id: '9', phenomenon_max_color_id: 3, timelaps_items: [] }] };
const lit = lireVigilance(bulletin([vent, cote, { domain_id: '2A10', phenomenon_items: [{ phenomenon_id: '9', timelaps_items: [cr(12, 20, 3)] }] }]), T)!;
assert.deepEqual(lit.deps.map((x) => [x.dep, x.niveau]), [['2A', 3], ['66', 3]]);
const il = ideesDuJour({ ...vide, vigilance: lit });
assert.match(il.find((i) => i.zone === '66')!.titre, /vagues-submersion/);
assert.ok(!il.some((i) => i.zone === '66' && i.format === 'Question'), 'vagues en orange : pas de jeu');
assert.equal(lireVigilance(bulletin([cote]), T), null, 'le 66 absent du bulletin ne veut pas dire vert');
const v6 = vigilance66(lit);
assert.deepEqual([v6.niveau, v6.affiches.length, v6.autres.map((x) => x.nom).join()], [3, 1, 'vagues-submersion']);
assert.equal(v6.affiches[0].quand, 'Dimanche 27 décembre, de 14h à 16h, puis à nouveau');
assert.match(v6.affiches[0].aussi, /vagues-submersion \(orange\)/);
assert.match(v6.autres[0].quand, /jusqu’à minuit au moins/);
assert.deepEqual(v6.affiches[0].creneaux.map((x) => x.niveau), [1, 2, 1, 2]);
const calme66 = vigilance66(lireVigilance(bulletin([{ domain_id: '66', phenomenon_items: [{ phenomenon_id: '1', timelaps_items: [cr(5, 23, 1)] }] }]), T)!);
assert.deepEqual([calme66.niveau, calme66.affiches.length], [1, 0]);

// Monde : trop vieux ou trop peu de stations, refusé.
const pt = (nom: string, p: string, v: number) => ({ id: nom, nom, pays: p, lat: 0, lon: 0, alt: 10, v, le: '2026-12-27T04:00Z', releves: 24 });
const monde: Monde = {
  maj: '2026-12-27T10:22Z', heures: 24, stations: 5080, chaud: [pt('Newman Arpt', 'AU', 42), pt('Curtin', 'AU', 39), pt('Joinville/Loyola Arpt', 'BR', 40), pt('Upington Arpt', 'ZA', 37)], froid: [pt('Yakutsk Arpt', 'RU', -40), pt('Tok Junction Arpt', 'US', -33.9), pt('Ulan-Bator', 'MN', -26)], vent: [],
  villes: [{ id: 'LFMP', nom: 'Perpignan', pays: 'FR', t: 14, tx: 16, tn: 5, heures: 24 }, { id: 'a', nom: 'Le Cap', pays: 'ZA', t: 15, tx: 16, tn: 5, heures: 23 }, { id: 'b', nom: 'Tokyo', pays: 'JP', t: 9, tx: 15, tn: 5, heures: 22 }],
};
assert.ok(lireMonde(monde, T));
assert.equal(lireMonde({ ...monde, stations: 300 }, T), null);
assert.equal(lireMonde(monde, T + 6 * 3_600_000), null);
const m = ideesDuJour({ ...vide, monde });
const de = (l: typeof m, id: string) => l.find((i) => i.id === `2026-12-27|${id}`)!;
assert.equal(de(m, 'monde-ecart').titre, '82°C d’écart sur la planète en 24 heures');
assert.match(de(m, 'monde-ecart').texte, /Iakoutsk \(Russie\), −40°C/);
assert.equal(de(m, 'monde-chaud').lignes!.length, 3, 'un seul lieu par pays');
assert.equal(de(m, 'monde-perpignan').titre.replace(/\s/g, ' '), 'Il a fait aussi doux à Perpignan qu’au Cap et à Tokyo');
assert.equal(ideesDuJour({ ...vide, monde: { ...monde, heures: 5 } }).filter((i) => i.zone === 'monde').length, 1, 'pas de classement sur une journée incomplète');
assert.deepEqual([nomAerodrome('Yakutsk Arpt'), nomAerodrome('Joinville/Loyola Arpt'), pays('AU')], ['Iakoutsk', 'Joinville', 'Australie']);

assert.ok(!de(ideesDuJour({ ...vide, monde: { ...monde, villes: monde.villes.map((x) => ({ ...x, heures: 18 })) } }), 'monde-perpignan'), 'heures manquantes : pas de comparaison');

// Le 66 : fiches de la veille, duel serré seulement, rien si la journée est incomplète.
const st = (nom: string, x: Partial<Station66>): Station66 => ({ id: nom, ...lieu66(nom), alt: 300, tx: null, txH: null, tn: null, tnH: null, raf: null, rafH: null, rr: null, var24: null, t: null, ...x });
const hier66: Journee66 = { jour: '2026-12-26', quand: 'hier', jusqua: '2026-12-26T23:00:00.000Z', complete: true, stations: [st('EUS', { tx: 19, tn: 3, raf: 71, rr: 0 }), st('CERET', { tx: 18, tn: 5, raf: 50, rr: 0 }), st('TORREILLES', { tx: 17, tn: 6, raf: 95, rr: 0 })], contraste: null, direction: 310, heureVar: null };
const l66 = ideesDuJour({ ...vide, hier66 });
assert.ok(de(l66, 'extremes') && de(l66, 'vent-66') && !de(l66, 'pluie-66'));
assert.ok(de(l66, 'extremes').texteCa);
assert.ok(!de(ideesDuJour({ ...vide, hier66: { ...hier66, complete: false } }), 'extremes'));
const veille = lireVeille({ maj: '2026-12-27T10:00Z', sites: 5, articles: 10, articles_po: 2, france: {}, po: { vent: 2 } }, T);
const avec = de(ideesDuJour({ ...vide, hier66, veille }), 'vent-66');
assert.equal(avec.articles, 2);
assert.ok(avec.note > de(l66, 'vent-66').note);
const serie = (f: (i: number) => number) => Array.from({ length: 40 }, (_, i) => f(i));
const sh = (id: string, nom: string, f: (i: number) => number) => ({ id, nom, commune: nom, secteur: 'Plaine', alt: 50, tx: serie(f), tn: serie(f), raf: serie(f), rr: serie(() => 0), records: {} });
const histo = (b: (i: number) => number) => ({ debut: '2026-11-17', fin: '2026-12-26', dates: serie((i) => i).map((i) => new Date(Date.parse('2026-11-17T12:00:00Z') + (i as number) * 86_400_000).toISOString().slice(0, 10)), stations: [sh('1', 'Eus', () => 15), sh('2', 'Céret', b)] }) as unknown as Histo66;
const d = duelDuJour(histo((i) => (i % 2 ? 16 : 14)), '2026-12-27')!;
assert.deepEqual([d.va, d.vb, d.jours], [15, 15, 30]);
// Duel et question du 66 : jamais sans vigilance lue ; permis quand le bulletin est lu et n'a rien pour le 66.
const jeux = (vigilance: EntreesIdees['vigilance']) => ideesDuJour({ ...vide, hier66, histo: histo((i) => (i % 2 ? 16 : 14)), vigilance }).filter((i) => i.zone === '66').map((i) => i.format);
const [illisible, rien, jaune, orangeJeux] = [jeux(null), jeux(lireVigilance(vigi(3, '2026-12-27T10:00:00Z'), T)), jeux(lireVigilance(vigi(2), T)), jeux(lireVigilance(vigi(3), T))];
assert.ok(!illisible.includes('Duel') && !illisible.includes('Question'));
assert.ok(illisible.includes('Classement') && illisible.includes('Chiffre du jour'), 'classements et chiffres restent proposés');
assert.ok(rien.includes('Duel') && rien.includes('Question'));
assert.ok(jaune.includes('Duel') && jaune.includes('Question'));
assert.ok(orangeJeux.includes('Alerte') && !orangeJeux.includes('Duel') && !orangeJeux.includes('Question'));
const hs = histo((i) => (i % 3 ? 16 : 15));
const sc = scoreDuel(hs, hs.stations[0], hs.stations[1], 'tx')!;
assert.deepEqual([sc.bande.length, sc.va, sc.jours - sc.va - sc.vb, sc.rb!.v], [30, 0, sc.bande.filter((x) => x === '=').length, 16]);
const jeu = { ...hier66, jour: '2026-12-27', stations: [st('EUS', {}), st('CERET', {})].map((s, i) => ({ ...s, id: String(i + 1) })) };
const fm = ficheDuel(jeu, '1', '2', 'tx', 'matin', histo((i) => (i % 2 ? 16 : 14)))!;
assert.deepEqual([fm.duel!.a.valeur, fm.duel!.b.valeur, fm.duel!.bande!.jours.length], ['15', '15', 30]);
assert.match(fm.duel!.b.bas!, /16°C le/);
assert.match(fm.texte, /et à combien/);
assert.equal(ficheDuel(jeu, '1', '2', 'rr', 'matin', hs)!.duel!.a.valeur, '?', 'que des égalités : pas de score');
assert.match(ficheDuel(jeu, '1', '2', 'tn', 'matin', hs)!.sous, /^Lundi 28 décembre/);
assert.equal(duelDuJour(histo(() => 20), '2026-12-27'), null, 'pas de duel joué d’avance');
assert.equal(duelDuJour(histo(() => 15), '2026-12-27'), null, 'pas de duel tout en égalités');

// Programme : une idée par zone ; publiée, elle laisse la place ; le format de la veille recule.
const p = programme(m, [], '2026-12-27');
assert.deepEqual(p.map((x) => x.zone), ['66', 'france', 'monde']);
const premier = p[2].idee!;
assert.equal(premier.id, '2026-12-27|monde-ecart');
assert.notEqual(programme(m, [premier], '2026-12-27')[2].idee!.id, premier.id);
assert.notEqual(programme(m, [{ ...premier, id: '2026-12-26|monde-ecart' }], '2026-12-27')[2].idee!.format, 'Comparaison');
assert.equal(programme(orange, [], '2026-12-27')[0].heure, 'tout de suite');

// Textes : ni « demain », ni astérisque, ni « NaN » ; version courte tenable sur X ; identifiants uniques.
for (let j = 0; j < 30; j++) {
  const jour = new Date(T + j * 86_400_000).toISOString().slice(0, 10);
  const l = ideesDuJour({ ...vide, jour, monde, hier66, histo: histo((i) => (i % 2 ? 16 : 14)) });
  assert.equal(new Set(l.map((i) => i.id)).size, l.length);
  for (const i of l) {
    assert.ok(!/\bdemain\b|\*|\bNaN\b|undefined|\bnull\b|Celsius/.test(`${i.titre} ${i.texte} ${i.court}`), `${i.id} : ${i.texte}`);
    assert.ok(i.court.length <= 270, i.court);
    assert.ok(i.titre && i.pourquoi && i.source && i.texte.includes('#'));
  }
}
assert.ok(raccourcir('Titre', 'x '.repeat(200), 'Fin').length <= 270);
console.log('idees-posts : ok');
