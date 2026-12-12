import type { Metadata } from 'next';
import JsonLd from '@/components/JsonLd';
import CalendrierInondations from '@/components/inondations/CalendrierInondations';
import { SITE_URL } from '@/lib/config';
import { ECART_VOISINES, ETENDUE_MAX, MENTION_CATNAT, SEUIL_EPISODES } from '@/lib/inondations/calendrier';

export const metadata: Metadata = {
  title: 'Le calendrier des inondations : le mois où elles débutent le plus souvent, par département',
  description:
    'Dans chaque département, quel mois voit débuter le plus souvent les inondations reconnues en catastrophe naturelle ? Carte et tableau calculés depuis 1982 à partir de la base GASPAR (Géorisques), par catégorie, avec histogramme mois par mois, export JPG et CSV.',
  alternates: { canonical: '/outils/calendrier-inondations/' },
};

export default function PageCalendrierInondations() {
  return (
    <>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'WebApplication',
          name: 'Le calendrier des inondations',
          url: `${SITE_URL}/outils/calendrier-inondations/`,
          applicationCategory: 'UtilitiesApplication',
          operatingSystem: 'Web',
          inLanguage: 'fr-FR',
          isAccessibleForFree: true,
          description: 'Mois où débutent le plus souvent les épisodes d’inondation reconnus en catastrophe naturelle, par département, d’après la base GASPAR (Géorisques).',
        }}
      />
      <h1 className="text-3xl font-extrabold">Le calendrier des inondations</h1>
      <p className="mt-2 max-w-3xl text-muted">
        Dans quel mois débutent le plus souvent les inondations reconnues en catastrophe naturelle, département par département ? La carte est recalculée pour la période et les catégories choisies, à partir
        des arrêtés publiés dans la base GASPAR. Cliquez sur un département pour voir sa répartition mois par mois.
      </p>

      <div className="mt-6">
        <CalendrierInondations />
      </div>

      <section className="prose-tool mt-10 max-w-3xl text-sm">
        <h2>Méthode</h2>
        <ul>
          <li>
            <strong>Source</strong> : base GASPAR de Géorisques (ministère de la Transition écologique), fichier des arrêtés de catastrophe naturelle. Il compte une ligne par commune et par péril reconnu, avec la
            date de début et la date de fin de l’événement. Seule la <strong>date de début de l’événement</strong> est utilisée, jamais celle de l’arrêté ni de sa publication.
          </li>
          <li>
            <strong>Catégories</strong> : « inondations et coulées de boue » (périls ICB et COB), « remontées de nappe » (IRN) et « chocs mécaniques des vagues » (CMV). GASPAR n’a pas de catégorie « submersion
            marine » : les submersions sont en général reconnues en « inondations et coulées de boue », et le choc des vagues est le péril côtier le plus proche. Les catégories se cochent séparément.
          </li>
          <li>
            <strong>Doublons</strong> : un même événement touche souvent des dizaines de communes, et GASPAR n’a pas d’identifiant d’événement (l’identifiant fourni est celui de l’arrêté, qui peut réunir des
            événements sans rapport, et un même événement peut être reconnu en plusieurs arrêtés). Dans chaque département, les reconnaissances des catégories choisies dont les dates de début sont à{' '}
            {ECART_VOISINES} jours au plus l’une de l’autre, de proche en proche et sur {ETENDUE_MAX} jours au plus, forment un seul <strong>épisode</strong>. Il compte une fois, quel que soit le nombre de
            communes ; son mois est celui de sa première date de début.
          </li>
          <li>
            <strong>Mois dominant</strong> : mois qui compte le plus d’épisodes. Quand plusieurs mois sont à égalité, le département est rayé de leurs couleurs et compté à part. Sous {SEUIL_EPISODES} épisodes,
            aucun mois n’est désigné (hachures grises).
          </li>
        </ul>
        <h2>Limites à connaître</h2>
        <ul>
          <li>{MENTION_CATNAT} Une inondation sans demande de reconnaissance, ou dont la demande a été refusée, n’apparaît pas.</li>
          <li>
            Le regroupement en épisodes reste une approximation : deux événements distincts à moins de {ECART_VOISINES} jours d’intervalle sont fusionnés, et un événement dont les communes ont reçu des dates de
            début éloignées peut être compté deux fois.
          </li>
          <li>
            Les premières reconnaissances datent d’août 1982 (la loi date de juillet 1982). Les dernières années sont incomplètes : une reconnaissance est publiée des mois, parfois plus d’un an, après
            l’événement.
          </li>
          <li>Seuls les départements de métropole et de Corse sont cartographiés ; l’outre-mer est exclu.</li>
          <li>C’est une statistique du passé : elle ne dit rien du risque actuel ni des prochaines inondations. Pour la situation en cours, consultez Vigicrues et la vigilance de Météo-France.</li>
        </ul>
        <p className="mt-4 text-xs text-muted">
          Source : Géorisques, base GASPAR (arrêtés de catastrophe naturelle), Licence Ouverte Etalab 2.0, traitée par Alertes Météo. Contours : IGN Admin Express (Licence ouverte Etalab).
        </p>
      </section>
    </>
  );
}
