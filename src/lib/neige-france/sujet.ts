import type { ConfigClimat, Evenement, SujetClimat } from '@/lib/climat-video/config';
import { pourcent, surfaceArrondie } from './carte';
import { dateDuJour, DIX_ANS, moyennesHivers, SURFACE_FRANCE, type DonneesNeige } from './donnees';
import type { ZoneNeige } from './zones';

type Hivers = ReturnType<typeof moyennesHivers>;

/**
 * Les plus grandes surfaces enneigées de la période : le jour le plus enneigé de chacun des hivers les plus marquants. Rien que des dates
 * tirées des données ; à égalité (petite zone couverte en entier), les plus récents. Les cinq premiers sont affichés d'office.
 */
export function grandsEpisodes(d: DonneesNeige, hivers: Hivers, choix: ConfigClimat['choixEvenements'], j0: number, j1: number): Evenement[] {
  return hivers
    .map((h) => {
      let m = -1;
      for (let j = Math.max(h.debut, j0); j <= Math.min(h.fin, j1); j++) if (!Number.isNaN(d.surface[j]) && (m < 0 || d.surface[j] > d.surface[m])) m = j;
      return m;
    })
    .filter((j) => j >= 0 && d.surface[j] > 0)
    .sort((a, b) => d.surface[b] - d.surface[a] || b - a)
    .slice(0, 10)
    .map((jour, k) => {
      const date = dateDuJour(d, jour).toISOString().slice(0, 10);
      return { jour, date, valeur: d.surface[jour], nom: choix[date]?.nom ?? '', actif: choix[date]?.actif ?? k < 5 };
    });
}

/** La neige, présentée au moteur d'habillage climatologique. `partSans` : part (%) sans neige depuis dix ans, comptée par la carte du même jour. */
export function sujetNeige(o: { d: DonneesNeige; zone: ZoneNeige | null; aire: number; hivers: Hivers; evenements: Evenement[]; j0: number; partSans: () => number }): SujetClimat {
  const { d, zone, aire } = o;
  let max = 0;
  for (const v of d.surface) if (v > max) max = v;
  const plafond = zone ? aire * ([0.1, 0.2, 0.5, 1].find((p) => max <= p * aire * 1.0001) ?? 1) : 500_000;
  const de = (zone?.de ?? 'du pays').toUpperCase();
  return {
    titre: 'DEPUIS QUAND N’A-T-IL PAS [NEIGÉ] {CHEZ VOUS} ?',
    sousTitre: `L’histoire de la neige ${zone?.lieu ?? 'en France'} depuis ${dateDuJour(d, o.j0).getUTCFullYear()}`,
    indicateurs: (n) => {
      const s = d.surface[n];
      const manque = Number.isNaN(s);
      return [
        { valeur: manque ? '–' : surfaceArrondie(s), legende: manque ? ['DONNÉE', 'MANQUANTE'] : ['KM² SOUS', 'LA NEIGE'], ton: 'froid' },
        { valeur: manque ? '–' : `${pourcent(Math.min(100, (s / (zone ? aire : SURFACE_FRANCE)) * 100))} %`, legende: [de, /RÉGION|ZONE/.test(de) ? 'ENNEIGÉE' : 'ENNEIGÉ'], ton: 'froid' },
        n >= DIX_ANS
          ? { valeur: o.partSans() > 0 && o.partSans() < 0.05 ? '< 0,1 %' : `${pourcent(o.partSans())} %`, legende: ['SANS NEIGE DEPUIS', '10 ANS OU PLUS'], ton: 'chaud' }
          : { valeur: '–', legende: ['SANS NEIGE 10 ANS :', 'CONNU DÈS 1968'], ton: 'chaud' },
      ];
    },
    legende: (n) => ({
      actuel: ['NEIGE', 'CE JOUR-LÀ'],
      echelle: ['TEMPS ÉCOULÉ DEPUIS', 'LA DERNIÈRE NEIGE'],
      reperes: ['0', '5 ANS', '10 ANS'],
      absent: ['AUCUNE NEIGE', 'DEPUIS 10 ANS', 'OU PLUS'],
      inconnu: n < DIX_ANS ? ['PAS DE NEIGE VUE', 'DEPUIS JANV. 1958'] : null,
    }),
    graphe: {
      titre: zone ? `SURFACE ENNEIGÉE (% ${zone.de})` : 'SURFACE ENNEIGÉE (milliers de km²)',
      valeurs: d.surface,
      saisons: o.hivers,
      max: plafond,
      graduations: zone ? [0, 0.5, 1].map((p) => ({ v: p * plafond, texte: String(Math.round(((p * plafond) / aire) * 100)) })) : [0, 200, 400].map((v) => ({ v: v * 1000, texte: String(v) })),
      legendeJour: 'chaque jour',
      legendeSaison: 'moyenne de l’hiver',
    },
    evenements: o.evenements,
    texteEvenement: (e) => `${surfaceArrondie(e.valeur)} km² sous la neige`,
    sources: [
      'Météo-France, réanalyse SIM2 (Safran-Isba), grille de 8 km, Licence Ouverte. Hiver : sept. à août.',
      'Neige reconstituée sur une grille à partir des observations, pas mesurée dans chaque commune.',
      'Neige : au moins 1 cm au sol dans la journée, ou chute d’environ 2 cm.',
    ],
  };
}
