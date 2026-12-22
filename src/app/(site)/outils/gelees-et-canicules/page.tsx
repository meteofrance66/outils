import type { Metadata } from 'next';
import JsonLd from '@/components/JsonLd';
import TemperaturesCommune from '@/components/temperatures/TemperaturesCommune';
import { SITE_URL } from '@/lib/config';

const TITRE = 'Gelées, nuits tropicales et canicules depuis 1959';
const DESCRIPTION =
  'Jours de gel, nuits tropicales, fortes chaleurs, canicules, records de l’année et réchauffement de votre commune depuis 1959, année par année, d’après la réanalyse SIM2 de Météo-France. Export en image et en vidéo MP4.';

export const metadata: Metadata = {
  title: `${TITRE}, commune par commune`,
  description: DESCRIPTION,
  alternates: { canonical: '/outils/gelees-et-canicules/' },
};

export default function PageGeleesCanicules() {
  return (
    <>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'WebApplication',
          name: TITRE,
          url: `${SITE_URL}/outils/gelees-et-canicules/`,
          applicationCategory: 'UtilitiesApplication',
          operatingSystem: 'Web',
          inLanguage: 'fr-FR',
          isAccessibleForFree: true,
          description: DESCRIPTION,
        }}
      />
      <h1 className="text-3xl font-extrabold">{TITRE}</h1>
      <p className="mt-2 max-w-3xl text-muted">
        Une barre par année : choisissez un thème et une commune, lancez l’aperçu, puis exportez l’image ou la vidéo.
      </p>
      <div className="mt-6">
        <TemperaturesCommune />
      </div>
      <section className="prose-tool mt-10 max-w-3xl text-sm">
        <h2>Méthode</h2>
        <ul>
          <li>
            <strong>Données</strong> : températures minimale et maximale de chaque journée depuis le 1er janvier 1959, réanalyse SIM2 (Safran) de Météo-France, grille de 8 km, Licence Ouverte.
            La commune prend la maille dont le centre est le plus proche.
          </li>
          <li>
            <strong>Gelées</strong> : jours où la minimale descend à 0°C ou en dessous ; gelées fortes à −5°C ou en dessous ; jours sans dégel quand la maximale reste à 0°C ou en dessous.
          </li>
          <li>
            <strong>Nuits tropicales</strong> : nuits où la minimale ne descend pas sous 20°C.
          </li>
          <li>
            <strong>Fortes chaleurs</strong> : jours où la maximale atteint 30°C, puis 35°C.
          </li>
          <li>
            <strong>Canicules</strong> : la règle de la vigilance canicule. Pour chaque jour, on fait la moyenne des minimales et celle des maximales sur ce jour et les deux suivants. Quand les deux moyennes atteignent les seuils du
            département, les trois jours comptent comme jours de canicule. Seuils fixés en 2004 (InVS et Météo-France, système d’alerte canicule et santé, 2005).
          </li>
          <li>
            <strong>Comparaison</strong> : moyenne de 1961 à 1990, face à celle des dix dernières années complètes.
          </li>
        </ul>
        <h2>Limites à connaître</h2>
        <ul>
          <li>Une maille de 8 km représente une moyenne : en montagne, son altitude peut différer de celle de la commune, et la chaleur propre au centre des grandes villes n’est pas reproduite. Les nuits tropicales y sont donc moins nombreuses que dans un centre-ville.</li>
          <li>Les valeurs viennent d’une reconstitution, pas d’un thermomètre : un record de la maille peut différer du record de la station voisine.</li>
          <li>
            SIM2 n’est pas une série homogénéisée : les stations qui la nourrissent ont changé au fil des décennies. En montagne et en Corse surtout, une partie de l’écart entre 1961-1990 et aujourd’hui peut venir de ces
            changements et non du climat.
          </li>
          <li>Les canicules sont recalculées ici avec les seuils officiels. Elles ne reprennent pas les vigilances réellement émises, qui tenaient aussi compte des prévisions.</li>
          <li>L’année en cours est incomplète : elle est signalée et n’entre pas dans les moyennes.</li>
        </ul>
      </section>
    </>
  );
}
