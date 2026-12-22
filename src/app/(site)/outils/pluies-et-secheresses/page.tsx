import type { Metadata } from 'next';
import JsonLd from '@/components/JsonLd';
import TemperaturesCommune from '@/components/temperatures/TemperaturesCommune';
import { SITE_URL } from '@/lib/config';

const TITRE = 'Pluies et sécheresses depuis 1959';
const DESCRIPTION =
  'Pluie de l’année, fortes pluies, jour le plus arrosé, jours sans pluie et sécheresse des sols de votre commune depuis 1959, année par année, d’après la réanalyse SIM2 de Météo-France. Export en image et en vidéo MP4.';

export const metadata: Metadata = {
  title: `${TITRE}, commune par commune`,
  description: DESCRIPTION,
  alternates: { canonical: '/outils/pluies-et-secheresses/' },
};

export default function PagePluiesSecheresses() {
  return (
    <>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'WebApplication',
          name: TITRE,
          url: `${SITE_URL}/outils/pluies-et-secheresses/`,
          applicationCategory: 'UtilitiesApplication',
          operatingSystem: 'Web',
          inLanguage: 'fr-FR',
          isAccessibleForFree: true,
          description: DESCRIPTION,
        }}
      />
      <h1 className="text-3xl font-extrabold">{TITRE}</h1>
      <p className="mt-2 max-w-3xl text-muted">Une barre par année : choisissez un thème et une commune, lancez l’aperçu, puis exportez l’image ou la vidéo.</p>
      <div className="mt-6">
        <TemperaturesCommune outil="precipitations" />
      </div>
      <section className="prose-tool mt-10 max-w-3xl text-sm">
        <h2>Méthode</h2>
        <ul>
          <li>
            <strong>Données</strong> : pluie et neige de chaque journée depuis le 1er janvier 1959, réanalyse SIM2 (Safran-Isba) de Météo-France, grille de 8 km, Licence Ouverte. Une journée va de 6h00 UTC à 6h00 UTC le
            lendemain. La commune prend la maille dont le centre est le plus proche.
          </li>
          <li>
            <strong>Pluie de l’année</strong> : somme de la pluie et de la neige (en eau) de l’année.
          </li>
          <li>
            <strong>Fortes pluies</strong> : jours de 20 mm ou plus, dont ceux de 50 mm ou plus.
          </li>
          <li>
            <strong>Jour le plus arrosé</strong> : le plus gros cumul de l’année en une journée.
          </li>
          <li>
            <strong>Jours sans pluie</strong> : la plus longue suite de jours à moins de 1 mm dans l’année.
          </li>
          <li>
            <strong>Sécheresse des sols</strong> : l’indice d’humidité des sols (SWI) du modèle Isba, comparé à celui des mêmes mois de 1991 à 2020. Un jour compte quand le sol est plus sec que 9 jours sur 10 de ce mois
            sur la période de référence : on en attend donc environ 36 par an en moyenne sur 1991-2020.
          </li>
          <li>
            <strong>Comparaison</strong> : moyenne de 1961 à 1990, face à celle des dix dernières années complètes.
          </li>
        </ul>
        <h2>Limites à connaître</h2>
        <ul>
          <li>Une maille de 8 km donne une moyenne : un orage très localisé y est lissé, et le pluviomètre le plus arrosé d’un épisode mesure souvent bien plus que la maille.</li>
          <li>Les valeurs viennent d’une reconstitution, pas d’un pluviomètre : un record de la maille peut différer de celui de la station voisine.</li>
          <li>SIM2 n’est pas une série homogénéisée : le réseau de pluviomètres a changé au fil des décennies, surtout en montagne.</li>
          <li>Une période sans pluie à cheval sur deux années compte dans chacune pour sa partie.</li>
          <li>L’humidité des sols est calculée par un modèle, pour un sol type de la maille : elle ne remplace pas une mesure dans un champ.</li>
          <li>L’année en cours est incomplète : elle est signalée et n’entre pas dans les moyennes.</li>
        </ul>
      </section>
    </>
  );
}
