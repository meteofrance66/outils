import type { Metadata } from 'next';
import CarteCoefficients from '@/components/marees/CarteCoefficients';
import { aujourdhuiParis } from '@/lib/carte-meteo/previsions-modeles';
import { grandesMarees } from '@/lib/marees/jours';
import { tracesFrance } from '@/lib/saisonnier/geo-france';

export const revalidate = 900;

export const metadata: Metadata = {
  title: 'Coefficients de marée : carte de France du jour et grandes marées',
  description:
    'Carte de France des coefficients de marée, jour par jour, avec les horaires des pleines mers dans 14 ports de Dunkerque à Saint-Jean-de-Luz, et les prochaines grandes marées. Export en JPG.',
  alternates: { canonical: '/outils/coefficients-maree/' },
};

export default async function PageCoefficientsMaree() {
  const aujourdhui = aujourdhuiParis();
  const traces = await tracesFrance().catch(() => []);
  return (
    <>
      <h1 className="text-3xl font-extrabold">Coefficients de marée</h1>
      <p className="mt-2 max-w-3xl text-muted">
        Le coefficient mesure l’ampleur de la marée, de 20 (très faible) à 120 (exceptionnelle). Il est calculé pour Brest et vaut pour toute la Manche et l’Atlantique.
      </p>
      <CarteCoefficients aujourdhui={aujourdhui} traces={traces} grandes={grandesMarees(aujourdhui, 365)} />
      <section className="prose-tool mt-10 max-w-3xl text-sm">
        <h2>À savoir</h2>
        <ul>
          <li>
            <strong>Calcul Alertes Météo, à titre indicatif</strong> : ce ne sont pas les coefficients officiels du SHOM. L’écart est en général de 0 à 1 point, parfois 2. Les horaires sont ceux de la marée théorique, en heure de Paris.
          </li>
          <li>
            <strong>Ne pas utiliser pour naviguer</strong>, ni pour franchir un passage submersible : consultez{' '}
            <a href="https://maree.shom.fr/" target="_blank" rel="noopener noreferrer">maree.shom.fr</a>.
          </li>
          <li>
            <strong>Sans la météo</strong> : une dépression et un vent fort vers la côte font monter la mer plus haut que prévu.
          </li>
          <li>
            <strong>Méditerranée</strong> : la marée y est très faible, il n’y a pas de coefficient.
          </li>
          <li>
            <strong>Source</strong> : constantes des marégraphes TICON-4 (Hart-Davis et al., 2025, SEANOE), CC BY 4.0, via Open Waters ; calcul Alertes Météo.
          </li>
        </ul>
      </section>
    </>
  );
}
