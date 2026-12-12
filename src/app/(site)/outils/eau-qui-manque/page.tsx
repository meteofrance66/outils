import type { Metadata } from 'next';
import JsonLd from '@/components/JsonLd';
import EauQuiManque from '@/components/eau-qui-manque/EauQuiManque';
import { SITE_URL } from '@/lib/config';
import { INDICATEUR, MENTION_EAU } from '@/lib/eau-qui-manque/restrictions';

export const metadata: Metadata = {
  title: 'L’eau qui manque : historique des restrictions d’eau, commune par commune',
  description:
    'Combien de jours chaque commune a-t-elle passé sous restriction d’eau (vigilance, alerte, alerte renforcée, crise) depuis 2017 ? Carte communale calculée à partir de l’historique VigiEau, par ressource, avec détail par commune, tableau, CSV et export JPG.',
  alternates: { canonical: '/outils/eau-qui-manque/' },
};

export default function PageEauQuiManque() {
  return (
    <>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'WebApplication',
          name: 'L’eau qui manque : historique des restrictions d’eau',
          url: `${SITE_URL}/outils/eau-qui-manque/`,
          applicationCategory: 'UtilitiesApplication',
          operatingSystem: 'Web',
          inLanguage: 'fr-FR',
          isAccessibleForFree: true,
          description: 'Nombre de jours sous restriction d’eau par commune, d’après l’historique VigiEau des arrêtés préfectoraux de sécheresse.',
        }}
      />
      <h1 className="text-3xl font-extrabold">L’eau qui manque : historique des restrictions d’eau</h1>
      <p className="mt-2 max-w-3xl text-muted">
        Combien de jours chaque commune a-t-elle passé sous restriction d’eau ? La carte compte, commune par commune, les jours où un arrêté préfectoral de sécheresse imposait le niveau choisi, pour la
        période, le seuil et les ressources de votre choix. Cliquez sur une commune pour voir son calendrier des restrictions.
      </p>

      <div className="mt-6">
        <EauQuiManque />
      </div>

      <section className="prose-tool mt-10 max-w-3xl text-sm">
        <h2>Méthode</h2>
        <ul>
          <li>
            <strong>Source</strong> : jeu de données « Donnée Sécheresse - VigiEau » du ministère de la Transition écologique, sur data.gouv.fr. Son fichier « Historique Communes » donne, pour chaque commune et
            chaque jour, le niveau de restriction le plus élevé en vigueur pour les eaux superficielles, les eaux souterraines et l’eau potable. Il reprend les archives de l’ancien outil Propluvia. Les arrêtés
            servent aussi à dater la couverture de chaque département et à lister les arrêtés publiés.
          </li>
          <li>
            <strong>Dates</strong> : ce sont les dates d’application et de levée des arrêtés. Quand un arrêté est remplacé ou modifié, VigiEau le clôt la veille de l’entrée en vigueur du suivant, et les
            chevauchements sont déjà résolus jour par jour.
          </li>
          <li>
            <strong>Comptage</strong> : pour les ressources choisies, le niveau du jour est le plus élevé d’entre elles. Le jour compte s’il atteint le seuil. Chaque jour compte donc une seule fois, quel que soit
            le nombre d’arrêtés, de zones ou de ressources concernés, et aucun cumul ne peut dépasser la durée de la période.
          </li>
          <li>
            <strong>Rattachement géographique</strong> : les arrêtés visent des zones d’alerte (bassins, nappes), pas des communes. VigiEau attribue à une commune le niveau le plus élevé des zones qui la
            recoupent, même si une zone n’en couvre qu’une partie. Nous avons croisé les contours des zones d’alerte (dernière version archivée) et ceux des communes. Une commune est signalée quand une
            deuxième zone d’un même type en couvre au moins 10 %, ou quand les zones ne couvrent qu’une partie de son territoire. La restriction peut alors ne concerner qu’une partie de la commune : ces
            communes sont rayées sur demande et indiquées dans le détail et dans le CSV.
          </li>
          <li>
            <strong>Communes</strong> : référentiel du Code officiel géographique 2026 (Insee), contours simplifiés Etalab 2026. Les codes VigiEau sont rattachés aux communes actuelles en suivant les
            fusions et changements de code de l’Insee. Quand VigiEau fournit déjà le code actuel, c’est lui qui est retenu ; sinon, une commune nouvelle reçoit le niveau le plus élevé de ses anciennes
            communes.
          </li>
          <li>
            <strong>Données absentes</strong> : un jour n’est documenté qu’à partir du 1er janvier de l’année du premier arrêté archivé du département, et l’eau potable seulement depuis son entrée dans
            VigiEau, en avril 2024. Un jour non documenté n’est jamais compté comme « sans restriction » : il est exclu du calcul, et la couverture de chaque commune est indiquée.
          </li>
        </ul>
        <h2>Pourquoi 2017 par défaut</h2>
        <p>
          Avant 2012, les archives ne contiennent aucun niveau « alerte » ou supérieur. De 2012 à 2016, entre 33 et 80 départements seulement ont un arrêté archivé chaque année, ce qui signale des archives
          lacunaires. À partir de 2017, tous les départements de métropole ont au moins un arrêté archivé, et presque tous les années sèches. La carte démarre donc au 1er janvier 2017 ; les années
          antérieures restent consultables, avec un avertissement.
        </p>
        <h2>Limites à connaître</h2>
        <ul>
          <li>{INDICATEUR}</li>
          <li>
            Un même niveau (« alerte », « crise ») ne correspond pas aux mêmes interdictions d’un département à l’autre : elles dépendent de chaque arrêté. Consultez l’arrêté (lien dans le détail de la
            commune) ou VigiEau pour les usages concernés.
          </li>
          <li>Les données sont un extrait des saisies des services de l’État ; seules les publications légales des préfectures font foi.</li>
          <li>Les zones d’alerte ont changé au fil des ans ; le repérage des communes partagées s’appuie sur leur dernière version archivée.</li>
          <li>{MENTION_EAU}</li>
        </ul>
        <p className="mt-4 text-xs text-muted">
          Sources : VigiEau (ministère de la Transition écologique), Licence Ouverte Etalab 2.0 ; Insee, Code officiel géographique 2026 ; contours communaux Etalab (IGN Admin Express) ; population :
          geo.api.gouv.fr. Traitement : Alertes Météo.
        </p>
      </section>
    </>
  );
}
