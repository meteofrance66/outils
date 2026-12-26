import { typographieFr } from './affiche-textes';
import { MOIS_FR } from './bilans-temperature';
import { jourSemaine } from './deux-jours';
import { dansLieu } from './liste';
import type { Sujet } from './studio-presse';

/** Studio Presse : les deux tableaux, proposés tous les jours (note basse : l'actualité passe avant). */
export function sujetsTableaux(jour: string, zone: string): Sujet[] {
  const lieu = dansLieu(zone);
  const suivant = new Date(Date.parse(`${jour}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  const mois = Number(jour.slice(5, 7)) - 1;
  // De novembre à mars, le froid est aussi un sujet.
  const froid = mois >= 10 || mois <= 2;
  return [
    {
      id: 'deux-jours', note: 44, rubrique: 'Prévisions', couleur: '#d97706', carte: 'deux-jours',
      titre: typographieFr(`Températures : quel écart entre ${jourSemaine(jour)} et ${jourSemaine(suivant)} ?`),
      texte: typographieFr(`Un tableau ville par ville ${lieu} : la température de ${jourSemaine(jour)}, celle de ${jourSemaine(suivant)} et la différence entre les deux.`),
    },
    {
      id: 'palmares', note: 43, rubrique: 'Climat', couleur: '#c1121f', carte: 'palmares',
      titre: typographieFr(`Les températures les plus élevées ${lieu} en ${MOIS_FR[mois]}`),
      texte: typographieFr(`Le palmarès de toutes les stations de Météo-France, avec la valeur la plus forte d’hier ou d’aujourd’hui à côté.`),
    },
    ...(froid ? [{
      id: 'palmares-froid', note: 42, rubrique: 'Climat', couleur: '#1f66b8', carte: 'palmares-froid' as const,
      titre: typographieFr(`Les températures les plus basses ${lieu} en ${MOIS_FR[mois]}`),
      texte: typographieFr(`Les plus grands froids mesurés un mois ${/^[ao]/.test(MOIS_FR[mois]) ? 'd’' : 'de '}${MOIS_FR[mois]}, station par station.`),
    }] : []),
  ];
}
