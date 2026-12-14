import type { Metadata } from 'next';
import Link from 'next/link';
import ActuAffiches from '@/components/carte-meteo/ActuAffiches';
import QualiteAir from '@/components/pollution/QualiteAir';

export const metadata: Metadata = {
  title: 'Actu : affiches des températures et radar de la pluie, prêts pour les réseaux',
  description:
    "Visuels de l'actualité météo à publier : affiche des températures observées (en direct, maximales et minimales du jour) et radar de la pluie en image, vidéo MP4 et GIF animé, pour la France, une région ou un département, aux formats 4:5, 16:9, 9:16 et presse imprimée.",
  alternates: { canonical: '/outils/actu/' },
};

export default function PageActu() {
  return (
    <>
      <h1 className="text-3xl font-extrabold">Actu : les visuels du moment</h1>
      <p className="mt-4 flex flex-wrap gap-2">
        <Link href="/outils/observations-en-direct/" className="inline-block rounded-lg border border-border px-4 py-2 text-sm font-semibold">
          Observations en direct (cartes de toutes les mesures)
        </Link>
        <Link href="/outils/carte-meteo/carte-alerte/" className="inline-block rounded-lg border border-border px-4 py-2 text-sm font-semibold">
          Alertes réseaux
        </Link>
      </p>
      <div className="mt-6">
        <ActuAffiches />
      </div>
      <h2 id="qualite-air" className="mt-12 text-2xl font-extrabold">
        Qualité de l’air : hier, aujourd’hui et demain
      </h2>
      <p className="mt-2 max-w-3xl text-muted">
        Indice ATMO officiel de chaque commune, publié vers 11 h par les observatoires régionaux de la qualité de l&apos;air (AASQA) via Atmo France, pour
        hier, aujourd&apos;hui et demain ; ou prévision sur 4 jours d&apos;après Copernicus (CAMS, ensemble des modèles européens), plus la veille, classée avec les mêmes seuils, de
        « Bon » à « Extrêmement mauvais ».
      </p>
      <div className="mt-4">
        <QualiteAir />
      </div>
      <p className="mt-8 max-w-3xl text-muted">
        L&apos;affiche des températures reprend les relevés des stations Météo-France (en direct, maximales ou minimales du jour) avec un titre et un
        sous-titre proposés automatiquement, modifiables. Le radar montre la pluie observée par Météo-France puis son extrapolation à une heure
        (calcul d&apos;Alertes-Météo, pas une prévision officielle) : image fixe en JPG, vidéo MP4 ou GIF animé. Chaque visuel se règle par zone (France,
        région, département), par palette de couleurs et par format.
      </p>
    </>
  );
}
