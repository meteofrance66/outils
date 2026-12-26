import 'server-only';
import { ajouterJours, aujourdhuiParis, ECHEANCE_MAX, MODELES, modeleDisponible, type ModeleMeteo, type ModeleSource, type PointCarte } from './previsions-modeles';
import { chargerPrevisionsVilles } from './sources';
import { pictoDepuisPrevision } from './pictos';

/**
 * Choix des prévisions de la semaine : mélange des modèles selon l'échéance (par défaut), moyenne de tous les modèles qui couvrent
 * chaque jour (« tous »), ou un seul modèle. Un modèle à courte échéance est complété par le CEP au-delà de sa portée : les modèles
 * retenus chaque jour sont rendus avec le jour, l'affiche les cite.
 */
export type ChoixSemaine = 'melange' | 'tous' | ModeleSource;
const MODELES_SEULS = MODELES.filter((m) => m.id !== 'moyenne').map((m) => m.id as ModeleSource);
export const CHOIX_SEMAINE: ChoixSemaine[] = ['melange', 'tous', ...MODELES_SEULS];
export const NOMBRE_JOURS_SEMAINE = 7;

export const NOMS: Partial<Record<ModeleMeteo, string>> = {
  arome: 'AROME', aromeifs: 'AROME-IFS', harmonie2km: 'Harmonie', harmonie: 'Harmonie', wrf: 'WRF', arpege: 'ARPEGE', arpege025: 'ARPEGE',
  cep: 'CEP', gfs: 'GFS', aifs: 'AIFS', icon: 'ICON', iconeu: 'ICON-EU', iconch1: 'ICON-CH1', iconch2: 'ICON-CH2', ukmo: 'UKMO',
};

export interface JourSemaine {
  date: string;
  mini: number | null;
  maxi: number | null;
  /** Cumul de la journée (mm). */
  pluie: number | null;
  /** Rafale la plus forte (km/h) de 8 h à 18 h (entre celle de la ville et la plus forte à 7 km, moyenne des modèles), et direction d'où vient le vent à ce moment (degrés). */
  rafale: number | null;
  direction: number | null;
  /** Picto (jeu Alertes Météo). */
  picto: string | null;
  /** Modèles retenus ce jour-là. */
  modeles: string[];
}
export interface VilleSemaine {
  code: string;
  nom: string;
  lat: number;
  lon: number;
  prioritaire?: boolean;
  jours: JourSemaine[];
}

/**
 * Modèles d'un jour (J+n) pour le mélange, d'après la règle du prévisionniste : les modèles fins d'abord.
 * J0 et J+1 : moyenne AROME + Harmonie + WRF ; J+2 : Harmonie + WRF ; J+3 : CEP + ARPEGE ; ensuite le CEP seul.
 * Un modèle absent du département ou trop court pour ce jour est laissé de côté ; à défaut, le CEP.
 */
export function modelesDuJour(n: number, dep: string, choix: ChoixSemaine): ModeleMeteo[][] {
  if (choix === 'tous') {
    // Chaque modèle qui couvre ce jour compte une fois (Harmonie 2 km remplace Harmonie KNMI, ARPEGE 0,25° double ARPEGE : écarté).
    const tous = MODELES_SEULS.filter((m) => modeleDisponible(m, dep) && ECHEANCE_MAX[m] >= n);
    const groupes = tous.filter((m) => m !== 'harmonie2km' && m !== 'harmonie' && m !== 'arpege025').map((m) => [m] as ModeleMeteo[]);
    const harmonie = (['harmonie2km', 'harmonie'] as ModeleMeteo[]).filter((m) => tous.includes(m as ModeleSource));
    if (harmonie.length) groupes.push(harmonie);
    return groupes.length ? groupes : [['cep']];
  }
  if (choix !== 'melange') return modeleDisponible(choix, dep) && ECHEANCE_MAX[choix] >= n ? [[choix]] : [['cep']];
  // Harmonie : la version 2 km quand elle est publiée pour le département et ce jour, sinon l'Harmonie européenne.
  const harmonie: ModeleMeteo[] = ['harmonie2km', 'harmonie'];
  const voulus: ModeleMeteo[][] = n <= 1 ? [['arome'], harmonie, ['wrf']] : n === 2 ? [harmonie, ['wrf']] : n === 3 ? [['cep'], ['arpege']] : [['cep']];
  const possibles = voulus.map((g) => g.filter((m) => modeleDisponible(m, dep) && ECHEANCE_MAX[m] >= n)).filter((g) => g.length);
  return possibles.length ? possibles : [['cep']];
}

/** Villes d'un jour pour un emplacement du mélange : le premier modèle de la liste qui a des données. */
export async function villesDuPremier(modeles: ModeleMeteo[], date: string, dep: string): Promise<{ modele: ModeleMeteo; p: PointCarte }[]> {
  for (const m of modeles) {
    try {
      const pts = await chargerPrevisionsVilles(m, date, dep);
      if (pts.length) return pts.map((p) => ({ modele: m, p }));
    } catch {
      // Modèle sans données ce jour-là : on passe au suivant.
    }
  }
  return [];
}

export const moyenne = (v: (number | null | undefined)[]) => {
  const ok = v.filter((x): x is number => x != null && Number.isFinite(x));
  return ok.length ? ok.reduce((a, b) => a + b, 0) / ok.length : null;
};
/** Temps sensible le plus fréquent ; à égalité, le plus fort (orage avant pluie, pluie avant nuages). */
const codeMajoritaire = (v: (number | null | undefined)[]) => {
  const n = new Map<number, number>();
  for (const c of v) if (c != null) n.set(c, (n.get(c) ?? 0) + 1);
  return [...n.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0]?.[0] ?? null;
};

function jourDepuisPoints(date: string, points: { modele: ModeleMeteo; p: PointCarte }[], pourVent: { p: PointCarte }[] = []): JourSemaine {
  const pp = points.map((x) => x.p);
  const mini = moyenne(pp.map((p) => p.mini));
  const maxi = moyenne(pp.map((p) => p.maxi));
  const pluie = moyenne(pp.map((p) => p.pluieJournee));
  const nuages = moyenne(pp.map((p) => p.nuagesJournee));
  const code = codeMajoritaire(pp.map((p) => p.codeJournee));
  const voile = pp.filter((p) => p.voileJournee).length * 2 > pp.length;
  // Rafale : moyenne des modèles du jour (garder la plus forte exagérait), direction du modèle le plus proche de cette moyenne (une moyenne de directions n'a pas de sens).
  const rafales = [...pp, ...pourVent.map((x) => x.p)].filter((p) => p.rafaleProche != null);
  const rafaleMoyenne = moyenne(rafales.map((p) => p.rafaleProche));
  const avecRafale = rafales.sort((a, b) => Math.abs(a.rafaleProche! - rafaleMoyenne!) - Math.abs(b.rafaleProche! - rafaleMoyenne!))[0];
  const picto = pp.length ? (pictoDepuisPrevision({ code, nuages, pluie, temperature: maxi, voile }, 'alertes') as string) : null;
  return {
    date,
    mini: mini == null ? null : Math.round(mini * 10) / 10,
    maxi: maxi == null ? null : Math.round(maxi * 10) / 10,
    pluie: pluie == null ? null : Math.round(Math.max(0, pluie) * 10) / 10,
    // Rafales annoncées de 5 en 5 km/h, comme sur les autres cartes.
    rafale: rafaleMoyenne == null ? null : Math.round(rafaleMoyenne / 5) * 5,
    direction: avecRafale?.directionRafaleProche ?? null,
    picto,
    modeles: [...new Set(points.map((x) => NOMS[x.modele] ?? x.modele))],
  };
}

/** Prévisions des 7 prochains jours (aujourd'hui compris) pour les villes d'un département. Aucune valeur inventée : un jour sans donnée reste vide. */
export async function previsionsSemaine(dep: string, choix: ChoixSemaine): Promise<{ debut: string; villes: VilleSemaine[] }> {
  const debut = aujourdhuiParis();
  const dates = Array.from({ length: NOMBRE_JOURS_SEMAINE }, (_, n) => ajouterJours(debut, n));
  const parJour = await Promise.all(
    dates.map(async (date, n) => {
      const modeles = modelesDuJour(n, dep, choix);
      const res = await Promise.all(modeles.map((g) => villesDuPremier(g, date, dep)));
      let points = res.flat();
      // Aucun modèle choisi n'a ce jour-là : le CEP, pour ne laisser aucun jour vide (cité dans les modèles du jour).
      if (!points.length && choix !== 'cep') points = await villesDuPremier(['cep'], date, dep);
      // Rafales du mélange : ARPEGE et le CEP comptent aussi les premiers jours, les modèles fins seuls annonçaient trop fort (tramontane).
      const autres = choix === 'melange' ? (['arpege', 'cep'] as ModeleMeteo[]).filter((m) => modeleDisponible(m, dep) && ECHEANCE_MAX[m] >= n && !modeles.some((g) => g.includes(m))) : [];
      const pourVent = n <= 2 ? (await Promise.all(autres.map((m) => villesDuPremier([m], date, dep)))).flat() : [];
      return { points, pourVent };
    })
  );
  // Villes : celles du modèle de longue échéance (présentes les 7 jours), sinon celles du premier jour.
  const reference = parJour[parJour.length - 1].points.length ? parJour[parJour.length - 1].points : parJour[0].points;
  const villes = new Map<string, Omit<VilleSemaine, 'jours'>>();
  for (const { p } of reference) if (!villes.has(p.code)) villes.set(p.code, { code: p.code, nom: p.nom, lat: p.lat ?? 0, lon: p.lon ?? 0, ...(p.prioritaire ? { prioritaire: true } : {}) });
  if (!villes.size) throw new Error(`Aucune prévision disponible pour le département ${dep}.`);
  return {
    debut,
    villes: [...villes.values()].map((v) => ({
      ...v,
      jours: dates.map((date, n) => jourDepuisPoints(date, parJour[n].points.filter((x) => x.p.code === v.code), parJour[n].pourVent.filter((x) => x.p.code === v.code))),
    })),
  };
}
