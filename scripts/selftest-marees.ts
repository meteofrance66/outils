import { grandesMarees, heureMaree, joursMaree, minuitParis, portsDuJour } from '../src/lib/marees/jours';

let echecs = 0;
const verifier = (nom: string, ok: boolean, detail = '') => {
  console.log(`${ok ? '✓' : '✗'} ${nom}${ok ? '' : ` : ${detail}`}`);
  if (!ok) echecs++;
};
// Coefficients publiés (horaire-maree.fr, Météo Consult, SHOM) : 1 point d'écart au plus.
const PUBLIES: Record<string, number[]> = {
  '2015-03-21': [118, 119], '2026-11-26': [101, 100], '2026-12-24': [96, 99], '2026-12-25': [101, 102], '2026-12-26': [101, 100], '2027-01-04': [49, 52], '2027-01-14': [63, 60],
  '2027-01-23': [103, 106], '2027-01-24': [107, 107], '2027-01-25': [105, 103], '2027-02-21': [105, 108], '2027-02-22': [110, 110], '2027-03-22': [102, 105], '2027-03-23': [106, 106], '2027-03-24': [105, 102],
  '2027-04-08': [97, 97], '2027-04-09': [96, 95], '2027-04-21': [97, 96], '2027-05-07': [96, 96], '2027-06-06': [95, 95], '2027-07-05': [98, 100], '2027-07-06': [101, 100], '2027-07-07': [99, 96],
  '2027-08-03': [104, 107], '2027-08-04': [108, 108], '2027-08-05': [107, 104], '2027-08-06': [100, 95], '2027-08-31': [98, 103], '2027-09-01': [108, 111], '2027-09-02': [112, 112], '2027-09-03': [110, 106], '2027-09-04': [101, 96],
  '2027-09-29': [98, 103], '2027-09-30': [106, 108], '2027-10-01': [109, 108], '2027-10-02': [106, 102], '2027-10-29': [98, 99], '2027-10-30': [99, 99],
};
for (const [d, ref] of Object.entries(PUBLIES)) {
  const c = joursMaree(d, 1)[0].coefs.map((x) => x.coef);
  verifier(`coefficients du ${d}`, c.length === ref.length && c.every((v, i) => Math.abs(v - ref[i]) <= 1), `${c.join('/')} au lieu de ${ref.join('/')}`);
}
verifier('minuit à Paris, hiver et été', new Date(minuitParis('2026-12-24')).toISOString() === '2026-12-23T23:00:00.000Z' && new Date(minuitParis('2027-07-14')).toISOString() === '2027-07-13T22:00:00.000Z');
verifier('heure de Paris', heureMaree(Date.parse('2026-12-24T04:32:10Z')) === '5 h 32');
// Un an de marées : jamais plus de 2 pleines mers par jour, pleines et basses mers alternées dans tous les ports.
let anomalies = '';
for (let k = 0; k < 365; k += 9) {
  const jour = joursMaree('2027-01-01', 365)[k].date;
  for (const p of portsDuJour(jour)) {
    const pm = p.marees.filter((m) => m.type === 'PM').length;
    if (pm < 1 || pm > 2 || p.marees.some((m, i) => i > 0 && m.type === p.marees[i - 1].type)) anomalies += ` ${p.nom} ${jour}`;
  }
}
verifier('pleines et basses mers alternées', !anomalies, anomalies);
const g = grandesMarees('2026-12-23', 365);
verifier('grandes marées : Noël 2026 en tête', g[0]?.du === '2026-12-25' || g[0]?.du === '2026-12-24', JSON.stringify(g[0]));
const pics = g.map((x) => `${x.pic} ${x.coef}`).join(', ');
verifier('grandes marées de 2027 : jour du plus fort coefficient', ['2027-01-24', '2027-02-22', '2027-03-23', '2027-07-06', '2027-08-04', '2027-09-02', '2027-10-01'].every((d) => pics.includes(d)), pics);
// Hauteurs au-dessus du zéro des cartes : pleines mers publiées à Brest, puis niveau de vive-eau (coefficient 95) du Shom dans chaque port.
const hBrest = (d: string, i: number) => portsDuJour(d).find((p) => p.id === 'brest')!.marees.filter((m) => m.type === 'PM')[i].h;
for (const [d, i, h] of [['2027-03-21', 0, 7.07], ['2027-03-21', 1, 7.09], ['2027-02-01', 0, 5.2], ['2027-10-02', 0, 7.35]] as const) verifier(`hauteur à Brest le ${d}`, Math.abs(hBrest(d, i) - h) <= 0.1, `${hBrest(d, i)} au lieu de ${h}`);
const PMVE: Record<string, number> = { dunkerque: 6.05, boulogne: 9, dieppe: 9.5, 'le-havre': 8, cherbourg: 6.45, 'saint-malo': 12.2, roscoff: 8.9, brest: 7.05, concarneau: 5.1, 'saint-nazaire': 5.9, 'les-sables': 5.35, 'la-rochelle': 6.1, arcachon: 4.35, 'saint-jean-de-luz': 4.35 };
const vives = joursMaree('2027-01-01', 365).filter((j) => j.coefs.length > 1 && j.coefs.every((c) => c.coef >= 92 && c.coef <= 98)).map((j) => portsDuJour(j.date));
for (const [id, ref] of Object.entries(PMVE)) {
  const h = vives.flatMap((v) => v.find((p) => p.id === id)!.marees.filter((m) => m.type === 'PM').map((m) => m.h));
  const moyenne = h.reduce((x, y) => x + y, 0) / h.length;
  verifier(`vive-eau à ${id} (${moyenne.toFixed(2)} m)`, Math.abs(moyenne - ref) <= 0.25, `${ref} m attendus`);
}
process.exit(echecs ? 1 : 0);
