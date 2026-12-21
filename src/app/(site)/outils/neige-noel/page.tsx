import type { Metadata } from 'next';
import Link from 'next/link';
import JsonLd from '@/components/JsonLd';
import NoelBlanc from '@/components/neige-france/NoelBlanc';
import { SITE_URL } from '@/lib/config';

const TITRE = 'Neige à Noël : les Noëls blancs depuis 1958';
const DESCRIPTION =
  'À quand remonte le dernier Noël blanc ? Carte de la neige du 25 décembre, année par année depuis 1958, pour la France, une région ou un département, d’après la réanalyse SIM2 de Météo-France. Export en image et en vidéo MP4.';

export const metadata: Metadata = { title: TITRE, description: DESCRIPTION, alternates: { canonical: '/outils/neige-noel/' } };

export default function PageNeigeNoel() {
  return (
    <>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'WebApplication',
          name: TITRE,
          url: `${SITE_URL}/outils/neige-noel/`,
          applicationCategory: 'UtilitiesApplication',
          operatingSystem: 'Web',
          inLanguage: 'fr-FR',
          isAccessibleForFree: true,
          description: DESCRIPTION,
        }}
      />
      <h1 className="text-3xl font-extrabold">{TITRE}</h1>
      <p className="mt-2 max-w-3xl text-muted">
        En blanc, la neige du 25 décembre de l’année affichée ; du bleu glacé au gris, un dernier Noël blanc de plus en plus lointain ; en ambre, aucun Noël blanc depuis 1958.
      </p>
      <div className="mt-6">
        <NoelBlanc />
      </div>
      <section className="prose-tool mt-10 max-w-3xl text-sm">
        <h2>Méthode</h2>
        <ul>
          <li>
            <strong>Noël blanc</strong> : au moins 1 cm de neige au sol à un moment du 25 décembre, ou une chute d’environ 2 cm dans la journée. La neige tombée la veille compte si elle tient encore.
          </li>
          <li>
            <strong>Pourcentages</strong> : part du territoire choisi, comptée sur les mailles de 8 km de la réanalyse SIM2 de Météo-France (Licence Ouverte).
          </li>
          <li>
            <strong>Limite</strong> : la neige est reconstituée par un modèle à partir des observations. Une fine couche très locale peut lui échapper.
          </li>
        </ul>
        <p>
          Tous les autres jours de l’année : <Link href="/outils/neige-france/">La neige en France depuis 1958</Link>.
        </p>
      </section>
    </>
  );
}
