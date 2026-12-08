import type { Metadata } from 'next';
import CarteMeteo, { type DonneesCarte } from '@/components/carte-meteo/CarteMeteo';
import { ChoixThemePage } from '@/components/carte-meteo/ChoixThemeCarte';
import PlanchesDemainSurDemande from '@/components/carte-meteo/PlanchesDemainSurDemande';
import PluieCumuls from '@/components/carte-meteo/PluieCumuls';
import SurDemande from '@/components/carte-meteo/SurDemande';
import { aujourdhuiParis } from '@/lib/carte-meteo/previsions-modeles';
import { chargerPrevisionsCarte } from '@/lib/carte-meteo/sources';

// La date « du jour » doit être celle de la requête ; les prévisions elles-mêmes sont mises en cache 30 min.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Carte météo France du jour — températures et rafales',
  description:
    "Carte de France des températures de l'après-midi et des rafales de vent (modèles AROME, Harmonie, CEP ou GFS), par région ou département, avec export en JPG.",
  alternates: { canonical: '/outils/carte-meteo/' },
};

/** Au premier chargement après un redémarrage, les 96 départements sont lus depuis GitHub : on n'attend pas plus de 9 s, le navigateur prend le relais. */
const avecDelai = <T,>(promesse: Promise<T>, ms: number) =>
  Promise.race([promesse, new Promise<T>((_, rejeter) => setTimeout(() => rejeter(new Error('délai dépassé')), ms))]);

export default async function PageCarteMeteo() {
  const aujourdhui = aujourdhuiParis();

  // Seule la carte du jour est préparée par le serveur ; si son chargement échoue ici, le composant retente côté navigateur.
  // La carte de demain, la planche (une carte par jour) et les cartes en couleurs ne sont chargées qu'à la demande (clic sur leur emplacement).
  let initial: DonneesCarte | null = null;
  try {
    initial = { modele: 'arome', dateISO: aujourdhui, points: await avecDelai(chargerPrevisionsCarte('arome', aujourdhui), 9000) };
  } catch (e) {
    console.error('Carte météo : France du jour indisponible', e);
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <h1 className="text-3xl font-extrabold">Carte météo France du jour</h1>
        <ChoixThemePage aujourdhui={aujourdhui} />
      </div>
      <p className="mt-2 text-muted sm:whitespace-nowrap">
        Températures de l&apos;après-midi et rafales de vent, par région ou département. Pictos et valeurs modifiables avant export en JPG.
      </p>
      <nav aria-label="Plus bas sur la page" className="mt-3 flex flex-wrap gap-2 text-sm font-semibold">
        <a href="#planche-champs" className="rounded-full border border-border bg-surface px-4 py-1.5">
          Cartes en couleurs sur 2 ou 4 jours ↓
        </a>
        <a href="#pluie" className="rounded-full border border-border bg-surface px-4 py-1.5">
          Pluie tombée depuis 1 à 12 mois ↓
        </a>
      </nav>
      <div className="mt-6">
        <CarteMeteo aujourdhui={aujourdhui} initial={initial} reglages={{ jeuPictos: 'alertes-pro' }} themeEnHaut />
      </div>

      <h2 className="mt-12 text-2xl font-extrabold">France : demain après-midi, mini et maxi</h2>
      <p className="mt-2 text-muted">
        Option « Tendance » : la même carte sur 2 ou 4 jours à partir de demain, avec le mini le plus bas, le maxi le plus haut et le temps qui domine (modèle CEP).
        Pour une image avec une carte de France par jour, utilisez la planche juste dessous.
      </p>
      <SurDemande libelle="Afficher la carte de demain après-midi (mini et maxi)" hauteur={320}>
        <div className="mt-6">
          <CarteMeteo aujourdhui={aujourdhui} initial={null} reglages={{ jour: 1, miniMaxi: true, jeuPictos: 'alertes-pro', tailleIcones: 140 }} themeEnHaut />
        </div>
      </SurDemande>

      <div className="mt-12">
        <PlanchesDemainSurDemande aujourdhui={aujourdhui} />
      </div>

      <div id="pluie" className="mt-12 scroll-mt-4">
        <SurDemande libelle="Afficher la pluie tombée depuis 1 à 12 mois (département ou région)">
          <PluieCumuls />
        </SurDemande>
      </div>
    </>
  );
}
