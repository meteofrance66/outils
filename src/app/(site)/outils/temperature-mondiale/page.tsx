import type { Metadata } from 'next';
import JsonLd from '@/components/JsonLd';
import TemperatureMondiale from '@/components/temperature-mondiale/TemperatureMondiale';
import { SITE_URL } from '@/lib/config';

const TITRE = 'Température mondiale depuis 1850';
const DESCRIPTION =
  'La température moyenne du globe année par année depuis 1850 (HadCRUT5, Met Office), en écart à la moyenne 1850-1900, avec la prévision du Met Office pour l’année qui vient. Export en image et en vidéo MP4.';

export const metadata: Metadata = {
  title: `${TITRE} : le réchauffement année par année`,
  description: DESCRIPTION,
  alternates: { canonical: '/outils/temperature-mondiale/' },
};

export default function PageTemperatureMondiale() {
  return (
    <>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'WebApplication',
          name: TITRE,
          url: `${SITE_URL}/outils/temperature-mondiale/`,
          applicationCategory: 'UtilitiesApplication',
          operatingSystem: 'Web',
          inLanguage: 'fr-FR',
          isAccessibleForFree: true,
          description: DESCRIPTION,
        }}
      />
      <h1 className="text-3xl font-extrabold">{TITRE}</h1>
      <p className="mt-2 max-w-3xl text-muted">Une barre par année, du bleu au rouge, puis la prévision de l’année qui vient : lancez l’aperçu, puis exportez l’image ou la vidéo.</p>
      <div className="mt-6">
        <TemperatureMondiale />
      </div>
      <section className="prose-tool mt-10 max-w-3xl text-sm">
        <h2>Méthode</h2>
        <ul>
          <li>
            <strong>Données</strong> : HadCRUT5 (Met Office Hadley Centre et Climatic Research Unit de l’université d’East Anglia), moyenne mondiale de la température de l’air près du sol sur les continents et
            de la température de la mer en surface, chaque mois depuis janvier 1850. Licence Open Government. La série est relue chez le Met Office une fois par jour.
          </li>
          <li>
            <strong>Écart à 1850-1900</strong> : la série publiée donne l’écart à la moyenne 1961-1990. On retire à chaque année la moyenne de 1850 à 1900, la référence « préindustrielle » du GIEC et du Met Office. 2024
            vaut ainsi +1,55°C, comme dans les bilans du Met Office.
          </li>
          <li>
            <strong>Prévision</strong> : celle du Met Office publiée le 10 décembre 2026 : 2027 entre +1,58°C et +1,82°C, estimation centrale +1,70°C. Elle se change dans les réglages quand une nouvelle paraît.
          </li>
          <li>
            <strong>Couleurs</strong> : du bleu au rouge, le blanc correspondant à la moyenne 1961-1990, à la manière des « rayures du réchauffement ».
          </li>
        </ul>
        <h2>Limites à connaître</h2>
        <ul>
          <li>Les premières décennies sont moins sûres : il y avait peu de mesures. L’incertitude passe d’environ ±0,17°C en 1850 à ±0,04°C pour 2024.</li>
          <li>L’année en cours est incomplète : sa barre est en pointillé et sa valeur peut encore changer.</li>
          <li>
            Le seuil de 1,5°C de l’accord de Paris porte sur la moyenne de vingt ans, pas sur une seule année : une année au-dessus de 1,5°C ne veut pas dire que l’accord est déjà dépassé.
          </li>
          <li>Les autres séries mondiales (NASA, NOAA, Copernicus, Berkeley Earth) donnent des valeurs proches, mais pas identiques : quelques centièmes de degré d’écart, parfois un dixième.</li>
          <li>La prévision est une fourchette : le Met Office juge un record « très probable », pas certain.</li>
        </ul>
      </section>
    </>
  );
}
