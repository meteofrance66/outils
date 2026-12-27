import type { Metadata } from 'next';
import Link from 'next/link';
import BoutonsJours from '@/components/BoutonsJours';
import ActuAffiches from '@/components/carte-meteo/ActuAffiches';
import { aujourdhuiParis } from '@/lib/carte-meteo/previsions-modeles';
import { grandesMarees } from '@/lib/marees/jours';
import { tracesFrance } from '@/lib/saisonnier/geo-france';

export const revalidate = 900;

export const metadata: Metadata = {
  title: 'Actu : affiches des températures et radar de la pluie, prêts pour les réseaux',
  description:
    "Visuels de l'actualité météo à publier : affiches des relevés (températures en direct, maxi et mini du jour ; maxi, mini, pluie, rafales et soleil d'hier) et radar de la pluie en image, vidéo MP4 et GIF animé, pour la France, une région ou un département, aux formats 4:5, 16:9, 9:16 et presse imprimée.",
  alternates: { canonical: '/outils/actu/' },
};

export default async function PageActu() {
  const aujourdhui = aujourdhuiParis();
  const marees = { aujourdhui, traces: await tracesFrance().catch(() => []), grandes: grandesMarees(aujourdhui, 365) };
  return (
    <>
      <h1 className="text-3xl font-extrabold">Actu : les visuels du moment</h1>
      <BoutonsJours />
      <p className="mt-4 flex flex-wrap gap-2">
        <Link href="/outils/observations-en-direct/" className="inline-block rounded-lg border border-border px-4 py-2 text-sm font-semibold">
          Observations en direct (cartes de toutes les mesures)
        </Link>
        <Link href="/outils/carte-meteo/carte-alerte/" className="inline-block rounded-lg border border-border px-4 py-2 text-sm font-semibold">
          Alertes réseaux
        </Link>
      </p>
      <div className="mt-6">
        <ActuAffiches marees={marees} />
      </div>
      <p className="mt-8 max-w-3xl text-muted">
        Les affiches reprennent les relevés des stations Météo-France : aujourd&apos;hui (température en direct, maxi et mini du jour, pluie et rafales depuis minuit) et hier
        (maxi, mini, pluie, rafales et soleil), les maxi et mini du mois, et en climatologie les records du mois et du jour de chaque station, avec un titre et un sous-titre proposés automatiquement, modifiables. Le radar montre la pluie observée par Météo-France puis son extrapolation à une heure
        (calcul d&apos;Alertes-Météo, pas une prévision officielle) : image fixe en JPG, vidéo MP4 ou GIF animé. Chaque visuel se règle par zone (France,
        région, département), par palette de couleurs et par format.
      </p>
    </>
  );
}
