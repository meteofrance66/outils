/**
 * Marée astronomique calculée ici, à partir des constantes harmoniques des marégraphes français (TICON-4, CC BY 4.0, voir ports.ts).
 * Coefficient : hauteur de la pleine mer de Brest au-dessus du niveau moyen, onde semi-diurne seule, rapportée à l'unité de hauteur de
 * Brest (3,05 m), en centièmes. Il est donc le même pour toute la Manche et l'Atlantique ; il n'existe pas en Méditerranée.
 * Pour le coefficient, les ondes semi-diurnes de Brest sont ajustées de quelques millimètres (COEF_BREST) sur 76 coefficients publiés de 2015,
 * 2026 et 2027 : écart de 1 point au plus, y compris sur les périodes laissées de côté pendant l'ajustement (2 points auparavant).
 */
export type Constantes = Record<string, [amplitude: number, phase: number]>;
export interface PortMaree {
  id: string;
  nom: string;
  lat: number;
  lon: number;
  /** Niveau moyen au-dessus de la plus basse mer astronomique (m), proche du zéro des cartes. */
  moyen: number;
  c: Constantes;
}
export interface Maree { t: number; h: number; type: 'PM' | 'BM' }
export interface PleineMerBrest { t: number; coef: number }

const RAD = Math.PI / 180;
/** Unité de hauteur de Brest (m). */
const UNITE_BREST = 3.05;
/** Ondes de Brest propres au coefficient, à la place de celles du marégraphe (voir en tête). */
const COEF_BREST: Constantes = {
  M2: [2.052, 108.9], S2: [0.748, 148.3], N2: [0.412, 90], K2: [0.2, 149.5], NU2: [0.089, 90.2], MU2: [0.084, 105.4], '2N2': [0.045, 82], T2: [0.052, 139], L2: [0.023, 112],
};

/** [cycles par jour, s, h, p, p1, constante (degrés), correction nodale] */
type Nodale = '1' | 'M2' | 'K2' | 'K1' | 'O1' | 'L2' | 'M4' | 'M6' | 'M3' | '-M2' | 'MK';
const ONDES: Record<string, [number, number, number, number, number, number, Nodale]> = {
  M2: [2, -2, 2, 0, 0, 0, 'M2'], S2: [2, 0, 0, 0, 0, 0, '1'], N2: [2, -3, 2, 1, 0, 0, 'M2'], K2: [2, 0, 2, 0, 0, 0, 'K2'],
  '2N2': [2, -4, 2, 2, 0, 0, 'M2'], MU2: [2, -4, 4, 0, 0, 0, 'M2'], NU2: [2, -3, 4, -1, 0, 0, 'M2'], LAMBDA2: [2, -1, 0, 1, 0, 180, 'M2'],
  L2: [2, -1, 2, -1, 0, 180, 'L2'], T2: [2, 0, -1, 0, 1, 0, '1'], R2: [2, 0, 1, 0, -1, 180, '1'], EP2: [2, -5, 4, 1, 0, 0, 'M2'],
  '2SM2': [2, 2, -2, 0, 0, 0, '-M2'], MKS2: [2, -2, 4, 0, 0, 0, 'MK'],
  K1: [1, 0, 1, 0, 0, 90, 'K1'], O1: [1, -2, 1, 0, 0, 270, 'O1'], P1: [1, 0, -1, 0, 0, 270, '1'], Q1: [1, -3, 1, 1, 0, 270, 'O1'],
  M3: [3, -3, 3, 0, 0, 180, 'M3'], M4: [4, -4, 4, 0, 0, 0, 'M4'], MS4: [4, -2, 2, 0, 0, 0, 'M2'], MN4: [4, -5, 4, 1, 0, 0, 'M4'], S4: [4, 0, 0, 0, 0, 0, '1'],
  M6: [6, -6, 6, 0, 0, 0, 'M6'], '2MS6': [6, -4, 4, 0, 0, 0, 'M4'],
  SA: [0, 0, 1, 0, 0, 0, '1'], SSA: [0, 0, 2, 0, 0, 0, '1'], MM: [0, 1, 0, -1, 0, 0, '1'], MF: [0, 2, 0, 0, 0, 0, '1'],
};
/** Ondes retenues : le reste est de l'ordre du centimètre. */
export const NOMS_ONDES = Object.keys(ONDES);

function nodale(type: Nodale, N: number, p: number): [number, number] {
  const n = N * RAD;
  const m2: [number, number] = [1 - 0.037 * Math.cos(n), -2.1 * Math.sin(n)];
  const k2: [number, number] = [1.024 + 0.286 * Math.cos(n) + 0.008 * Math.cos(2 * n), -17.7 * Math.sin(n) + 0.7 * Math.sin(2 * n)];
  switch (type) {
    case 'M2': return m2;
    case '-M2': return [m2[0], -m2[1]];
    case 'M4': return [m2[0] ** 2, 2 * m2[1]];
    case 'M6': return [m2[0] ** 3, 3 * m2[1]];
    case 'M3': return [m2[0] ** 1.5, 1.5 * m2[1]];
    case 'K2': return k2;
    case 'MK': return [m2[0] * k2[0], m2[1] + k2[1]];
    case 'K1': return [1.006 + 0.115 * Math.cos(n), -8.9 * Math.sin(n) + 0.7 * Math.sin(2 * n)];
    case 'O1': return [1.009 + 0.187 * Math.cos(n) - 0.015 * Math.cos(2 * n), 10.8 * Math.sin(n) - 1.3 * Math.sin(2 * n)];
    case 'L2': {
      const q = p * RAD;
      const x = 1 - 0.2505 * Math.cos(2 * q) - 0.1102 * Math.cos(2 * q - n) - 0.0156 * Math.cos(2 * q - 2 * n) - 0.037 * Math.cos(n);
      const y = -0.2505 * Math.sin(2 * q) - 0.1102 * Math.sin(2 * q - n) - 0.0156 * Math.sin(2 * q - 2 * n) - 0.037 * Math.sin(n);
      return [Math.hypot(x, y), Math.atan2(y, x) / RAD];
    }
    default: return [1, 0];
  }
}

/** Longitudes moyennes de la Lune, du Soleil et de leurs orbites (degrés) à un instant (ms UTC). */
function astres(t: number) {
  const d = (t - Date.UTC(2000, 0, 1, 12)) / 86_400_000;
  return { s: 218.3165 + 13.17639648 * d, h: 280.4661 + 0.98564736 * d, p: 83.3532 + 0.11140353 * d, N: 125.0445 - 0.05295377 * d, p1: 282.9384 + 0.0000471 * d };
}

/** Hauteur (m) autour du niveau moyen. `semiDiurne` : ondes à deux cycles par jour seulement. */
function preparer(c: Constantes, milieu: number, semiDiurne = false): (t: number) => number {
  const a = astres(milieu);
  const ondes = Object.entries(c).flatMap(([nom, [amp, g]]) => {
    const o = ONDES[nom];
    if (!o || (semiDiurne && o[0] !== 2)) return [];
    const [f, u] = nodale(o[6], a.N, a.p);
    return [{ o, amp: amp * f, d: o[5] + u - g }];
  });
  return (t) => {
    const x = astres(t);
    const jour = ((t % 86_400_000) / 86_400_000) * 360;
    let h = 0;
    for (const { o, amp, d } of ondes) h += amp * Math.cos((o[0] * jour + o[1] * x.s + o[2] * x.h + o[3] * x.p + o[4] * x.p1 + d) * RAD);
    return h;
  };
}

const PAS = 6 * 60_000;
/** Pleines et basses mers entre deux instants (ms UTC). Deux maxima à moins de 4 h (tenue du plein au Havre) comptent pour une seule marée. */
function extremes(f: (t: number) => number, debut: number, fin: number): Maree[] {
  const bruts: Maree[] = [];
  let a = f(debut - PAS);
  let b = f(debut);
  for (let t = debut; t < fin; t += PAS) {
    const c = f(t + PAS);
    if ((b >= a && b > c) || (b <= a && b < c)) {
      const k = (a - c) / (2 * (a - 2 * b + c));
      bruts.push({ t: t + k * PAS, h: b - ((a - c) * k) / 4, type: b > c ? 'PM' : 'BM' });
    }
    a = b;
    b = c;
  }
  for (let i = 0; i + 1 < bruts.length; ) {
    // Petit creux ou petite bosse passagers : on retire la paire la moins marquée.
    if (bruts[i + 1].t - bruts[i].t < 2.5 * 3_600_000 && i > 0 && i + 2 < bruts.length) {
      const garde = bruts[i].type === 'PM' ? (bruts[i].h >= bruts[i + 2].h ? i : i + 2) : bruts[i].h <= bruts[i + 2].h ? i : i + 2;
      bruts.splice(i, 3, bruts[garde]);
    } else i++;
  }
  return bruts;
}

/** Marées d'un port ; hauteurs au-dessus de la plus basse mer astronomique. */
export function mareesPort(port: PortMaree, debut: number, fin: number): Maree[] {
  const marge = 4 * 3_600_000;
  return extremes(preparer(port.c, (debut + fin) / 2), debut - marge, fin + marge).filter((m) => m.t >= debut && m.t < fin).map((m) => ({ ...m, h: m.h + port.moyen }));
}

/** Pleines mers de Brest et leur coefficient. */
export function coefficients(brest: PortMaree, debut: number, fin: number): PleineMerBrest[] {
  const f = preparer({ ...brest.c, ...COEF_BREST }, (debut + fin) / 2, true);
  const semi = extremes(f, debut - 4 * 3_600_000, fin + 4 * 3_600_000).filter((m) => m.type === 'PM');
  return mareesPort(brest, debut, fin).filter((m) => m.type === 'PM').map((m) => {
    const proche = semi.reduce((x, y) => (Math.abs(y.t - m.t) < Math.abs(x.t - m.t) ? y : x));
    return { t: m.t, coef: Math.min(120, Math.max(20, Math.round((proche.h / UNITE_BREST) * 100))) };
  });
}
