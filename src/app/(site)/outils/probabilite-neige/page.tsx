import type { Metadata } from 'next';
import CartesNeigeProba from '@/components/neige-proba/CartesNeigeProba';
import { chargerNeigeProba } from '@/lib/neige-proba';
import { tracesFrance } from '@/lib/saisonnier/geo-france';

export const revalidate = 1800;

export const metadata: Metadata = {
  title: 'Probabilité de neige en % : cartes de France et d’Europe sur 10 jours',
  description:
    'Cartes de la probabilité de neige en pourcentage, jour par jour sur 10 jours, en France et en Europe, d’après les 50 simulations d’ensemble du CEP (ECMWF). Villes, tableau et export en JPG.',
  alternates: { canonical: '/outils/probabilite-neige/' },
};

export default async function PageProbabiliteNeige() {
  const [france, traces] = await Promise.all([chargerNeigeProba('france'), tracesFrance().catch(() => [])]);
  return (
    <>
      <h1 className="text-3xl font-extrabold">Probabilité de neige en %</h1>
      <p className="mt-2 max-w-3xl text-muted">
        Le risque qu’il neige, jour par jour sur 10 jours, en France et en Europe. Le CEP calcule 50 prévisions légèrement différentes : 60 % veut dire que 30 d’entre elles donnent de la neige à cet endroit ce jour-là.
      </p>
      <CartesNeigeProba france={france} traces={traces} />
      <section className="prose-tool mt-10 max-w-3xl text-sm">
        <h2>À savoir</h2>
        <ul>
          <li>
            <strong>Source</strong> : prévision d’ensemble du CEP (ECMWF), données ouvertes CC-BY-4.0, calculs de 0 h et 12 h UTC, traitée par Alertes Météo.
          </li>
          <li>
            <strong>Neige tombée, pas neige au sol</strong> : 1 mm d’eau est compté pour 1 cm de neige fraîche. Sur un sol doux, elle peut fondre en arrivant. « Neige, même faible » commence à 0,2 cm.
          </li>
          <li>
            <strong>Relief lissé</strong> : le modèle travaille par mailles d’environ 25 km. Le risque peut être plus fort sur un sommet, et plus faible au fond de la vallée voisine.
          </li>
          <li>
            <strong>Journée</strong> : de 0 h à 24 h UTC, soit de 1 h à 1 h le lendemain à l’heure d’hiver. Plus le jour est loin, plus la carte peut changer d’un calcul à l’autre.
          </li>
        </ul>
      </section>
    </>
  );
}
