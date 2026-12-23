import type { Metadata } from 'next';
import CartesFrance from '@/components/saisonnier/CartesFrance';
import { chargerFrance } from '@/lib/saisonnier/france';
import { chargerNasa } from '@/lib/saisonnier/nasa';
import { etiquettesFrance, masqueFrance, tracesFrance } from '@/lib/saisonnier/geo-france';

// Le fichier CFSv2 est reconstruit une fois par jour : la page se régénère toutes les heures.
export const revalidate = 3600;

export const metadata: Metadata = {
  title: 'Tendance à 9 mois : France — écarts de température et de pluie à la normale',
  description:
    'Neuf cartes de la France métropolitaine : écart de température et de pluie à la normale, mois par mois sur 9 mois, d’après le modèle saisonnier CFSv2 (NOAA), avec tableau et export en JPG.',
  alternates: { canonical: '/outils/tendance-9-mois-france/' },
};

export default async function PageTendanceNeufMoisFrance() {
  const [brute, nasa, traces, masque] = await Promise.all([chargerFrance(), chargerNasa(), tracesFrance().catch(() => []), masqueFrance().catch(() => null)]);
  const donnees = brute ? await etiquettesFrance(brute).catch(() => brute) : null;
  const franceNasa = nasa ? await etiquettesFrance(nasa.france).catch(() => nasa.france) : null;
  return (
    <>
      <h1 className="text-3xl font-extrabold">Tendance à 9 mois : France</h1>
      <p className="mt-2 max-w-3xl text-muted">
        Plus chaud ou plus frais, plus sec ou plus humide que la normale sur la France métropolitaine, mois par mois pendant 9 mois : la tendance du modèle saisonnier CFSv2 (NOAA), mise à jour chaque jour, ou celle du modèle de la NASA, mise à jour chaque mois. C’est une tendance, pas une prévision jour par jour.
      </p>
      {donnees ? (
        <CartesFrance donnees={donnees} nasa={nasa && franceNasa ? { donnees: franceNasa, publication: nasa.publication } : null} traces={traces} masque={masque} colonnes={2} />
      ) : (
        <p className="mt-6">La tendance à 9 mois n’est pas disponible pour le moment. Réessayez plus tard.</p>
      )}
    </>
  );
}
