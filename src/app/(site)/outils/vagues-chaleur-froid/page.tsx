import type { Metadata } from 'next';
import JsonLd from '@/components/JsonLd';
import VaguesTemperature from '@/components/vagues/VaguesTemperature';
import { SITE_URL } from '@/lib/config';

const TITRE = 'Vagues de chaleur et de froid depuis 1958';
const DESCRIPTION =
  'Toutes les vagues de chaleur et de froid de votre commune depuis 1958, année par année, d’après la réanalyse SIM2 de Météo-France : date, durée, intensité et sévérité. Export en image et en vidéo MP4.';

export const metadata: Metadata = {
  title: `${TITRE}, commune par commune`,
  description: DESCRIPTION,
  alternates: { canonical: '/outils/vagues-chaleur-froid/' },
};

export default function PageVagues() {
  return (
    <>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'WebApplication',
          name: TITRE,
          url: `${SITE_URL}/outils/vagues-chaleur-froid/`,
          applicationCategory: 'UtilitiesApplication',
          operatingSystem: 'Web',
          inLanguage: 'fr-FR',
          isAccessibleForFree: true,
          description: DESCRIPTION,
        }}
      />
      <h1 className="text-3xl font-extrabold">{TITRE}</h1>
      <p className="mt-2 max-w-3xl text-muted">
        Une bulle par vague : plus elle est grosse, plus la vague a été longue et intense. Choisissez une commune, lancez l’aperçu, puis exportez l’image ou la vidéo.
      </p>
      <div className="mt-6">
        <VaguesTemperature />
      </div>
      <section className="prose-tool mt-10 max-w-3xl text-sm">
        <h2>Méthode</h2>
        <ul>
          <li>
            <strong>Données</strong> : température moyenne de chaque journée depuis août 1958, réanalyse SIM2 (Safran) de Météo-France, grille de 8 km, Licence Ouverte.
          </li>
          <li>
            <strong>Seuils du lieu</strong> : calculés sur tous les jours de 1976 à 2005. Une vague de chaleur commence au-dessus de la valeur dépassée 2,5 % du temps et doit atteindre celle dépassée 0,5 % du temps. Pour le froid, la règle est la même à l’envers.
          </li>
          <li>
            <strong>Durée</strong> : trois jours au moins. La vague s’arrête après trois jours de suite repassés sous le seuil de début, ou dès un jour nettement en dessous (valeur dépassée 5 % du temps).
          </li>
          <li>
            <strong>Sévérité</strong> : écarts au seuil de début additionnés jour après jour, en °C·jours. La surface de la bulle lui est proportionnelle, avec la même échelle pour le chaud et le froid.
          </li>
        </ul>
        <h2>Limites à connaître</h2>
        <ul>
          <li>Une maille de 8 km représente une moyenne : en montagne, son altitude peut différer de celle de la commune, et la chaleur propre au centre des grandes villes n’est pas reproduite.</li>
          <li>Une vague de chaleur n’est pas forcément une canicule : la vigilance canicule repose sur d’autres seuils, de jour et de nuit, fixés par département.</li>
        </ul>
        <p>Méthode adaptée de : Ouzeau, Soubeyroux, Schneider, Vautard et Planton, « Heat waves analysis over France in present and future climate », Climate Services, 2016.</p>
      </section>
    </>
  );
}
