import { grandesMarees, heureMaree, joursMaree, minuitParis, portsDuJour } from '../src/lib/marees/jours';

let echecs = 0;
const verifier = (nom: string, ok: boolean, detail = '') => {
  console.log(`${ok ? '✓' : '✗'} ${nom}${ok ? '' : ` : ${detail}`}`);
  if (!ok) echecs++;
};
// Coefficients publiés (horaire-maree.fr, Météo Consult, SHOM) : 2 points d'écart au plus.
const PUBLIES: Record<string, number[]> = {
  '2015-03-21': [118, 119], '2026-11-26': [101, 100], '2026-12-24': [96, 99], '2026-12-25': [101, 102], '2026-12-26': [101, 100], '2027-01-04': [49, 52],
  '2027-01-14': [63, 60], '2027-01-23': [103, 106], '2027-01-24': [107, 107], '2027-02-22': [110, 110], '2027-08-04': [108, 108], '2027-09-01': [108, 111], '2027-09-02': [112, 112],
};
for (const [d, ref] of Object.entries(PUBLIES)) {
  const c = joursMaree(d, 1)[0].coefs.map((x) => x.coef);
  verifier(`coefficients du ${d}`, c.length === ref.length && c.every((v, i) => Math.abs(v - ref[i]) <= 2), `${c.join('/')} au lieu de ${ref.join('/')}`);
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
process.exit(echecs ? 1 : 0);
