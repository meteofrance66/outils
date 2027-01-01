/**
 * « Duel météo » : deux villes face à face sur 3 jours de prévision, 5 manches (chaleur, nuits, pluie, vent, soleil), un score.
 * Calcul pur : le serveur fournit les prévisions quotidiennes des deux villes. Les manches se jouent sur les valeurs affichées,
 * arrondi compris : deux valeurs écrites pareil font match nul.
 */
import type { CasesClimat } from './fiche-climat';

export interface VilleDuel {
  nom: string;
  dep: string;
  lat: number;
  lon: number;
}

/** Prévision quotidienne d'une ville (une valeur par jour). */
export interface PrevisionDuel {
  tx: (number | null)[];
  tn: (number | null)[];
  pluie: (number | null)[];
  rafales: (number | null)[];
  /** Durée d'ensoleillement (secondes). */
  soleil: (number | null)[];
}

export interface DonneesDuel {
  /** Jours AAAA-MM-JJ, heure de Paris. */
  jours: string[];
  a: PrevisionDuel;
  b: PrevisionDuel;
  source: string;
}

export interface Manche {
  id: 'jour' | 'nuit' | 'sec' | 'calme' | 'soleil';
  icone: string;
  nom: string;
  /** Ce qui est comparé : « maxi moyen », « pluie en 3 jours »… */
  mesure: string;
  a: string;
  b: string;
  gagnant: 'a' | 'b' | 'nul';
}

export interface Duel {
  a: VilleDuel;
  b: VilleDuel;
  jours: string[];
  /** « du samedi 2 au lundi 4 janvier ». */
  periode: string;
  manches: Manche[];
  score: [number, number];
  gagnant: 'a' | 'b' | 'nul';
  source: string;
}

const JOURS = 'dimanche lundi mardi mercredi jeudi vendredi samedi'.split(' ');
const MOIS = 'janvier février mars avril mai juin juillet août septembre octobre novembre décembre'.split(' ');
/** « 15,1 », « -2,3 », jamais « -0,0 ». */
const virgule = (x: number) => (Object.is(Math.round(x * 10) / 10, -0) ? 0 : x).toFixed(1).replace('.', ',').replace(/^-(0,0)$/, '$1');

function jourTexte(j: string, avecMois: boolean): string {
  const d = new Date(`${j}T12:00:00Z`);
  const n = d.getUTCDate();
  return `${JOURS[d.getUTCDay()]} ${n === 1 ? '1er' : n}${avecMois ? ` ${MOIS[d.getUTCMonth()]}` : ''}`;
}
export function periodeDuel(jours: string[]): string {
  const a = jours[0];
  const b = jours[jours.length - 1];
  return `du ${jourTexte(a, a.slice(5, 7) !== b.slice(5, 7))} au ${jourTexte(b, true)}`;
}

const valeurs = (l: (number | null)[]) => l.filter((x): x is number => x != null && Number.isFinite(x));
const moyenne = (l: (number | null)[]) => {
  const v = valeurs(l);
  return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null;
};
const somme = (l: (number | null)[]) => {
  const v = valeurs(l);
  return v.length ? v.reduce((s, x) => s + x, 0) : null;
};
const maxi = (l: (number | null)[]) => {
  const v = valeurs(l);
  return v.length ? Math.max(...v) : null;
};

/** Une manche : les deux valeurs arrondies comme affichées, puis la meilleure selon `plusGrand`. */
function manche(id: Manche['id'], icone: string, nom: string, mesure: string, va: number | null, vb: number | null, arrondi: (x: number) => number, ecrire: (x: number) => string, plusGrand: boolean): Manche | null {
  if (va == null || vb == null) return null;
  const x = arrondi(va);
  const y = arrondi(vb);
  return { id, icone, nom, mesure, a: ecrire(x), b: ecrire(y), gagnant: x === y ? 'nul' : (x > y) === plusGrand ? 'a' : 'b' };
}

export function calculerDuel(a: VilleDuel, b: VilleDuel, d: DonneesDuel): Duel | null {
  const r1 = (x: number) => Math.round(x * 10) / 10;
  const txA = moyenne(d.a.tx);
  const txB = moyenne(d.b.tx);
  const tnA = moyenne(d.a.tn);
  const tnB = moyenne(d.b.tn);
  // En pleine chaleur, la fraîcheur gagne ; le reste de l'année, la douceur.
  const chaleur = txA != null && txB != null && Math.min(txA, txB) >= 28;
  const nuitsChaudes = tnA != null && tnB != null && Math.min(tnA, tnB) >= 18;
  const degres = (x: number) => `${virgule(x)}°C`;
  const manches = [
    manche('jour', '🌡️', chaleur ? 'Le plus frais' : 'Le plus doux', 'maxi moyen', txA, txB, r1, degres, !chaleur),
    manche('nuit', '🌙', nuitsChaudes ? 'Les nuits les plus fraîches' : 'Les nuits les moins froides', 'mini moyen', tnA, tnB, r1, degres, !nuitsChaudes),
    manche('sec', '☂️', 'Le plus sec', `pluie en ${d.jours.length} jours`, somme(d.a.pluie), somme(d.b.pluie), r1, (x) => (x === 0 ? '0 mm' : `${virgule(x)} mm`), false),
    manche('calme', '💨', 'Le plus calme', 'plus forte rafale', maxi(d.a.rafales), maxi(d.b.rafales), Math.round, (x) => `${x} km/h`, false),
    manche('soleil', '☀️', 'Le plus ensoleillé', `soleil en ${d.jours.length} jours`, somme(d.a.soleil), somme(d.b.soleil), (x) => Math.round(x / 3600), (x) => `${x} h`, true),
  ].filter((m): m is Manche => !!m);
  if (manches.length < 3) return null;
  const score: [number, number] = [manches.filter((m) => m.gagnant === 'a').length, manches.filter((m) => m.gagnant === 'b').length];
  return { a, b, jours: d.jours, periode: periodeDuel(d.jours), manches, score, gagnant: score[0] === score[1] ? 'nul' : score[0] > score[1] ? 'a' : 'b', source: d.source };
}

export function titreDuel(d: Duel): string {
  return `${d.a.nom} ou ${d.b.nom} : qui aura le meilleur temps ?`.length <= 52 ? `${d.a.nom} ou ${d.b.nom} : qui aura le meilleur temps ?` : `Duel météo : ${d.a.nom} contre ${d.b.nom}`;
}
export function sousDuel(d: Duel): string {
  return `Duel météo en ${d.manches.length} manches, ${d.periode}`;
}
export function sourceDuel(d: Duel): string {
  return `Prévisions ${d.source}. Match nul quand les valeurs arrondies sont égales.`;
}

const nomGagnant = (d: Duel) => (d.gagnant === 'a' ? d.a.nom : d.gagnant === 'b' ? d.b.nom : '');

export function casesDuel(d: Duel): CasesClimat {
  const [x, y] = d.score;
  const nuls = d.manches.length - x - y;
  return {
    annee: [
      {
        nom: 'Vainqueur',
        valeur: d.gagnant === 'nul' ? 'Match nul' : nomGagnant(d),
        detail: `${Math.max(x, y)} manche${Math.max(x, y) > 1 ? 's' : ''} à ${Math.min(x, y)}${nuls ? `, ${nuls} nulle${nuls > 1 ? 's' : ''}` : ''}`,
        ton: 'soleil',
      },
      { nom: 'Score', valeur: `${x} – ${y}`, detail: `${d.a.nom} – ${d.b.nom}`, ton: 'pluie' },
    ],
    jours: [],
    records: [],
  };
}

export function texteDuel(d: Duel): string {
  const [x, y] = d.score;
  const lignes = d.manches.map((m) => `${m.icone} ${m.nom} : ${m.gagnant === 'nul' ? `égalité (${m.a} partout)` : `${m.gagnant === 'a' ? d.a.nom : d.b.nom} (${m.gagnant === 'a' ? m.a : m.b} contre ${m.gagnant === 'a' ? m.b : m.a})`}`);
  const fin = d.gagnant === 'nul' ? `Match nul, ${x} partout !` : `${nomGagnant(d)} l’emporte ${Math.max(x, y)} à ${Math.min(x, y)} !`;
  return [`⚔️ Duel météo : ${d.a.nom} contre ${d.b.nom}, ${d.periode}.`, '', ...lignes, '', `🏆 ${fin}`, '', 'Quel duel voulez-vous voir la prochaine fois ? 👇'].join('\n');
}
