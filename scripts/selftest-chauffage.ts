// « Chauffage et climatisation » d'une ville (Actu, Studio Presse) : degrés-jours, saison choisie, rangs, textes. npx tsx scripts/selftest-chauffage.ts
import assert from 'node:assert/strict';
import { calculerEnergie, casesEnergie, degresDuJour, ecartTexte, pastilleEnergie, sourceEnergie, sousTitreEnergie, texteEnergie, titreEnergie, type Energie } from '../src/lib/carte-meteo/chauffage';
import { caseDuJour, total, totalNormal } from '../src/lib/carte-meteo/pluie-manque';

const sp = (s: string) => s.replace(/[\u00a0\u202f]/g, ' ');
type S = Map<number, (number | null)[]>;
const st = { id: '66136001', nom: 'Perpignan', dep: '66', alt: 42 };
// Même calcul que l'outil « degrés-jours » : 2°C et 10°C, 12 degrés sous 18°C ; une valeur manquante, rien.
const un = (v: (number | null)[]) => new Map([[2020, v]]);
assert.deepEqual(degresDuJour('chauffage', un([20, 150, null]), un([100, 250, 100])).get(2020), [120, 0, null]);
assert.deepEqual(degresDuJour('climatisation', un([20, 200]), un([100, 300])).get(2020), [0, 40]);

/** Hiver (janvier-avril, octobre-décembre) à 8°C, été à 23°C. 2026 : 10°C l'automne, arrêtée au jour `fin`. */
const serie = (fin: string, ecart: number): S => {
  const s: S = new Map();
  for (let a = 1980; a <= 2026; a++) s.set(a, Array.from({ length: 366 }, (_, c) => {
    if ((c === 59 && a % 4) || (a === 2026 && c > caseDuJour(fin) % 366)) return null;
    const froid = c < 121 || c >= 274;
    return (froid ? (a === 2026 && c >= 274 ? 100 : a === 1985 && c >= 274 ? 20 : 80) : a === 2003 ? 260 : a === 2026 ? 250 : 230) + ecart;
  }));
  return s;
};
const lire = (fin: string, mode: Energie['mode'], a: number | null = null) => calculerEnergie(st, mode, serie(fin, -40), serie(fin, 40), a) as Energie;
const e = lire('2026-12-23', 'chauffage');
assert.deepEqual([e.du, e.au, total(e), totalNormal(e)], ['2026-09-01', '2026-12-23', 84 * 8, 840]);
assert.equal(sp(titreEnergie(e)), 'Perpignan :\n20 % de chauffage en moins');
assert.equal(sp(sousTitreEnergie(e)), 'Depuis le 1er septembre, besoin estimé d’après la température');
const c = casesEnergie(e);
assert.deepEqual([sp(c.annee[0].valeur), c.annee[1].valeur, c.annee[2].valeur, c.annee[3].valeur, c.annee[3].detail], ['−20 %', 'Le plus faible', '84', '10,0°C', 'de moyenne, 1er octobre']);
assert.deepEqual([c.records[2].detail, sp(c.records[2].valeur)], ['1985', '+60 %']);
const k = lire('2026-12-23', 'climatisation');
assert.deepEqual([k.du, k.rang!.mouilles, k.mouille.nom], ['2026-01-01', 2, '2003']);
assert.ok(total(k) > 1.8 * totalNormal(k));
const l = lire('2026-12-23', 'climatisation', 2003);
assert.equal(pastilleEnergie(l), 'ANNÉE 2003');
assert.match(sp(titreEnergie(l)), /clim 2,\d fois la normale$/);
// En début de saison, la précédente s'affiche, et celle qui commence n'est pas proposée.
assert.equal(lire('2026-09-20', 'chauffage').annee, 2025);
assert.deepEqual([lire('2026-09-20', 'chauffage', 2026).annee, lire('2026-09-20', 'chauffage', 2020).annees[0], e.annees[0]], [2025, 2025, 2026]);
assert.equal(lire('2026-03-20', 'climatisation').annee, 2025);
assert.equal(lire('2026-07-20', 'climatisation').annee, 2026);
// Pays frais : pas de climatisation.
assert.equal(calculerEnergie(st, 'climatisation', serie('2026-12-23', -140), serie('2026-12-23', 0), null), 'rare');
for (const x of [e, k, l, lire('2026-12-23', 'chauffage', 2024)]) {
  const t = [titreEnergie(x), sousTitreEnergie(x), sourceEnergie(x), texteEnergie(x), pastilleEnergie(x), JSON.stringify(casesEnergie(x))].join('\n');
  assert.ok(!/undefined|NaN|null|[Dd]emain/.test(t), t);
}
console.log('Chauffage et climatisation : tout est bon');
