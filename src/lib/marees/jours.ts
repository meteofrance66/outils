import { coefficients, mareesPort, type Maree, type PleineMerBrest } from './calcul';
import { BREST, PORTS_MAREE } from './ports';

const HEURE = 3_600_000;
const heureParis = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
/** Heure de Paris, « 5 h 32 ». */
export const heureMaree = (t: number) => {
  const [h, m] = heureParis.format(new Date(Math.round(t / 60_000) * 60_000)).split(':');
  return `${Number(h)} h ${m}`;
};
/** Hauteur d'eau, « 7,1 m ». */
export const hauteurMaree = (h: number) => `${h.toFixed(1).replace('.', ',')} m`;
/** Minuit à Paris (ms UTC) au début du jour. */
export function minuitParis(iso: string): number {
  const t = Date.parse(`${iso}T00:00:00Z`);
  // À 22 h UTC la veille il est minuit en été, 23 h en hiver.
  return heureParis.format(new Date(t - 2 * HEURE)).startsWith('00') ? t - 2 * HEURE : t - HEURE;
}
export const jourSuivant = (iso: string, n: number) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 24 * HEURE).toISOString().slice(0, 10);

export interface JourMaree { date: string; coefs: PleineMerBrest[] }
export function joursMaree(debut: string, n: number): JourMaree[] {
  return Array.from({ length: n }, (_, i) => {
    const date = jourSuivant(debut, i);
    return { date, coefs: coefficients(BREST, minuitParis(date), minuitParis(jourSuivant(date, 1))) };
  });
}
export function portsDuJour(date: string): { id: string; nom: string; lat: number; lon: number; marees: Maree[] }[] {
  const [a, b] = [minuitParis(date), minuitParis(jourSuivant(date, 1))];
  return PORTS_MAREE.map(({ id, nom, lat, lon, ...p }) => ({ id, nom, lat, lon, marees: mareesPort({ id, nom, lat, lon, ...p }, a, b) }));
}

/** Prochaines grandes marées (coefficient de 100 ou plus) : périodes de jours consécutifs, avec le jour du plus fort coefficient. */
export function grandesMarees(debut: string, jours: number): { du: string; au: string; pic: string; coef: number }[] {
  const res: { du: string; au: string; pic: string; coef: number }[] = [];
  // À coefficient égal, le jour dont les deux marées sont les plus fortes.
  let somme = 0;
  for (const j of joursMaree(debut, jours)) {
    const c = Math.max(0, ...j.coefs.map((x) => x.coef));
    if (c < 100) continue;
    const total = j.coefs.reduce((x, y) => x + y.coef, 0);
    const d = res[res.length - 1];
    if (d && jourSuivant(d.au, 1) === j.date) {
      d.au = j.date;
      if (c > d.coef || (c === d.coef && total > somme)) {
        Object.assign(d, { pic: j.date, coef: c });
        somme = total;
      }
    } else {
      res.push({ du: j.date, au: j.date, pic: j.date, coef: c });
      somme = total;
    }
  }
  return res;
}

export const NIVEAUX_COEF = [
  { min: 100, couleur: '#c2185b', texte: '#ffffff', nom: 'Grande marée' },
  { min: 90, couleur: '#ea580c', texte: '#ffffff', nom: 'Forte' },
  { min: 70, couleur: '#facc15', texte: '#0f172a', nom: 'Assez forte' },
  { min: 45, couleur: '#4ade80', texte: '#0f172a', nom: 'Moyenne' },
  { min: 0, couleur: '#7dd3fc', texte: '#0f172a', nom: 'Faible (mortes-eaux)' },
];
export const niveauCoef = (c: number) => NIVEAUX_COEF.find((n) => c >= n.min)!;
