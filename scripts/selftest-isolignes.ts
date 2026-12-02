import assert from 'node:assert/strict';
import type { Cellule } from '../src/lib/saisonnier/cfsv2';
import { calculerMasque, couleurClasse, CLASSES, libelleSeuil, lireMasque, placerEtiquettes, tracerPlages } from '../src/lib/saisonnier/isolignes';

/** Point (x, y) dans la zone d'une plage : règle pair-impair sur ses anneaux, comme le dessin SVG (fill-rule evenodd). */
function dedans(anneaux: number[][], x: number, y: number): boolean {
  let n = 0;
  for (const a of anneaux)
    for (let i = 0, j = a.length - 2; i < a.length; j = i, i += 2) {
      const [xi, yi, xj, yj] = [a[i], a[i + 1], a[j], a[j + 1]];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) n++;
    }
  return n % 2 === 1;
}

const cadre = { ouest: 0, est: 4, sud: 40, nord: 44 };
const L = 200;
const H = 200;
/** Grille 5 × 5 (1°) : `f(lat, lon)` pour la température. */
const grille = (f: (lat: number, lon: number) => number | null): Cellule[] => {
  const c: Cellule[] = [];
  for (let lat = 40; lat <= 44; lat++) for (let lon = 0; lon <= 4; lon++) c.push([lat, lon, f(lat, lon), 0]);
  return c;
};

// --- Champ uniforme : pas de courbe, seulement les plages couvrant tout le cadre -----------------------------------------
{
  const p = tracerPlages(grille(() => 0.7), 't', cadre, L, H)!;
  assert.deepEqual(p.plages.map((x) => x.seuil), [-3, -2, -1.5, -1, -0.5, 0.5], 'seuils sous la valeur : zone sur tout le cadre');
  for (const x of p.plages) {
    assert.equal(x.anneaux.length, 1);
    assert.ok(dedans(x.anneaux, 100, 100) && dedans(x.anneaux, 2, 2) && dedans(x.anneaux, 198, 198), 'le cadre entier est dans la zone');
  }
  assert.equal(p.plages[p.plages.length - 1].couleur, CLASSES.t.couleurs[6], '0,7 °C : classe 0,5 à 1');
}

// --- Bosse de 2,4 °C au centre : zones emboîtées, fermées, centrées ------------------------------------------------------
{
  const p = tracerPlages(grille((lat, lon) => 2.4 - 0.9 * Math.hypot(lat - 42, lon - 2)), 't', cadre, L, H)!;
  const seuils = p.plages.map((x) => x.seuil);
  assert.ok(seuils.includes(2) && !seuils.includes(3), 'courbe 2 °C présente, pas 3 °C');
  for (const x of p.plages) {
    assert.match(x.d, /^M[\d.\- ]+(L[\d.\- ]+)+Z/, 'chemin SVG fermé');
    assert.ok(dedans(x.anneaux, 100, 100), `centre dans la zone ≥ ${x.seuil}`);
  }
  const p2 = p.plages.find((x) => x.seuil === 2)!;
  const p1 = p.plages.find((x) => x.seuil === 1)!;
  assert.ok(!dedans(p2.anneaux, 15, 15), 'coin hors de la zone ≥ 2');
  // Emboîtement : tout point de la zone ≥ 2 est dans la zone ≥ 1.
  for (let x = 5; x < L; x += 10) for (let y = 5; y < H; y += 10) if (dedans(p2.anneaux, x, y)) assert.ok(dedans(p1.anneaux, x, y));
  // Symétrie : la courbe 2 °C fait à peu près un cercle autour du centre.
  const a = p2.anneaux[0];
  const rayons = [];
  for (let i = 0; i < a.length; i += 2) rayons.push(Math.hypot(a[i] - 100, a[i + 1] - 100));
  assert.ok(Math.max(...rayons) - Math.min(...rayons) < 6, 'courbe 2 °C ronde');
  // Étiquettes : rien en mer ; sur terre, au plus deux par courbe et bien séparées.
  assert.equal(placerEtiquettes(p.plages, () => false).length, 0);
  const et = placerEtiquettes(p.plages, () => true, 40);
  assert.ok(et.length > 0);
  for (const s of seuils) assert.ok(et.filter((e) => e.seuil === s).length <= 2);
  for (const e of et) for (const f of et) if (e !== f) assert.ok(Math.hypot(e.x - f.x, (e.y - f.y) * 1.6) >= 40);
}

// --- Maille sans valeur : comblée par ses voisines ----------------------------------------------------------------------
{
  const p = tracerPlages(grille((lat, lon) => (lat === 42 && lon === 2 ? null : 1.2)), 't', cadre, L, H)!;
  assert.equal(p.plages[p.plages.length - 1].seuil, 1, 'trou comblé à 1,2 °C : pas de courbe parasite');
  assert.equal(tracerPlages(grille(() => null), 't', cadre, L, H), null, 'aucune valeur : pas de carte');
}

// --- Libellés, couleurs, masque -----------------------------------------------------------------------------------------
assert.equal(libelleSeuil(0.5, 't'), '+0,5°');
assert.equal(libelleSeuil(-1, 't'), '−1°');
assert.equal(libelleSeuil(-25, 'pluie'), '−25 %');
assert.equal(couleurClasse(null, 't'), '#d4d4d8');
assert.equal(couleurClasse(0, 't'), CLASSES.t.couleurs[5]);
assert.equal(couleurClasse(0.5, 't'), CLASSES.t.couleurs[6], 'un seuil appartient à la classe du dessus');
assert.equal(couleurClasse(-80, 'pluie'), CLASSES.pluie.couleurs[0]);
assert.equal(couleurClasse(150, 'pluie'), CLASSES.pluie.couleurs[8]);
{
  // Masque 3 × 2 au pas de 10 px : seul le point (10, 0) est sur terre (bit 1).
  const surTerre = lireMasque({ pas: 10, nx: 3, ny: 2, bits: Buffer.from([0b10]).toString('base64') })!;
  assert.ok(surTerre(10, 0) && surTerre(12, 3));
  assert.ok(!surTerre(0, 0) && !surTerre(20, 10) && !surTerre(-10, 0) && !surTerre(100, 0));
  assert.equal(lireMasque(null), null);
}
{
  // Masque calculé d'un carré de 1 à 3° E et de 41 à 43° N : pixels 50 à 150 dans le cadre 0–4° E, 40–44° N de 200 px.
  const surTerre = lireMasque(calculerMasque([[[1, 41], [3, 41], [3, 43], [1, 43], [1, 41]]], cadre, L, H, 10))!;
  assert.ok(surTerre(100, 100) && surTerre(60, 60) && surTerre(140, 140));
  assert.ok(!surTerre(10, 10) && !surTerre(190, 100) && !surTerre(100, 30) && !surTerre(100, 170));
}

console.log('selftest-isolignes : OK');
