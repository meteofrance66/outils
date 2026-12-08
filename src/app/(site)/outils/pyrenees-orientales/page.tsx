import type { Metadata } from 'next';
import AnimationReleves from '@/components/carte-meteo/AnimationReleves';
import Link from 'next/link';
import AnimationsMeteo from '@/components/carte-meteo/AnimationsMeteo';
import BilanMoisPlanche from '@/components/carte-meteo/BilanMoisPlanche';
import CarteMeteo from '@/components/carte-meteo/CarteMeteo';
import CartesInfo from '@/components/carte-meteo/CartesInfo';
import PlanchesJours from '@/components/carte-meteo/PlanchesJours';
import PlancheChamps from '@/components/carte-meteo/PlancheChamps';
import PlancheTramontane from '@/components/carte-meteo/PlancheTramontane';
import PluieCumuls from '@/components/carte-meteo/PluieCumuls';
import { aujourdhuiParis, estModele, MODELES, type ModeleSource } from '@/lib/carte-meteo/previsions-modeles';
import { chargerSeriesAnimation, type SeriesAnimation } from '@/lib/carte-meteo/sources';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Pyrénées-Orientales (66) : cartes, tableaux et animations météo',
  description:
    "Toutes les cartes météo des Pyrénées-Orientales sur une page : carte du jour avec pictos, planche par jour et tableau des villes, cartes infos (gel, orage, neige, rafales), animations pluie, vent et températures sur l'Occitanie, bilan du mois.",
  alternates: { canonical: '/outils/pyrenees-orientales/' },
};

const MODELES_ANIMATION: ModeleSource[] = ['cep', 'gfs', 'arpege', 'arome'];
/** Modèles au choix pour la planche par jour : CEP (à 15 jours), GFS (15 jours), ARPEGE (3 jours) et Harmonie KNMI 5,5 km (demain). */
const MODELES_PLANCHE: ModeleSource[] = ['cep', 'gfs', 'arpege', 'harmonie'];
const DEPARTEMENT = '66';

export default async function PagePyreneesOrientales({ searchParams }: { searchParams: Promise<{ modele?: string }> }) {
  const { modele: demande } = await searchParams;
  const modele: ModeleSource = estModele(demande ?? null) && MODELES_ANIMATION.includes(demande as ModeleSource) ? (demande as ModeleSource) : 'cep';
  const infos = MODELES.find((m) => m.id === modele)!;
  const aujourdhui = aujourdhuiParis();

  let animation: SeriesAnimation | null = null;
  try {
    animation = await chargerSeriesAnimation(modele, aujourdhui, 5);
  } catch (e) {
    console.error('Animations Pyrénées-Orientales indisponibles', modele, e);
  }

  return (
    <>
      <h1 className="text-3xl font-extrabold">Pyrénées-Orientales (66) : cartes, tableaux et animations</h1>
      <p className="mt-2 max-w-3xl text-muted">
        Tout ce qu&apos;il faut pour le département sur une seule page : la carte avec pictos, la planche par jour (2 à 16 jours ou week-end) avec son tableau, les cartes infos (gel,
        orage, neige, rafales…), les animations pluie, vent et températures sur l&apos;Occitanie, puis le bilan du mois. Chaque carte, planche ou tableau s&apos;exporte en JPG.
      </p>
      <nav aria-label="Sections" className="mt-4 flex flex-wrap gap-2 text-sm font-semibold">
        {[
          ['#carte', 'Carte du jour'],
          ['#planche', 'Planche et tableau'],
          ['#tramontane', 'Tramontane 7 jours'],
          ['#pluie', 'Pluie 1 à 12 mois'],
          ['#planche-champs', 'Cartes en couleurs'],
          ['#infos', 'Cartes infos'],
          ['#animation-releves', 'Relevés animés'],
          ['#animation', 'Animations'],
          ['#bilan', 'Bilan du mois'],
        ].map(([href, libelle]) => (
          <a key={href} href={href} className="rounded-full border border-border bg-surface px-4 py-1.5">
            {libelle}
          </a>
        ))}
      </nav>

      <h2 id="carte" className="mt-12 scroll-mt-4 text-2xl font-extrabold">
        La carte avec pictos
      </h2>
      <div className="mt-6">
        <CarteMeteo aujourdhui={aujourdhui} initial={null} reglages={{ niveau: 'departement', departement: DEPARTEMENT, jour: 1, modele: 'moyenne', densite: 'leger', periode: 'apres-midi', tailleIcones: 110, jeuPictos: 'alertes-pro' }} habillage="catalan" />
      </div>

      <div id="planche" className="mt-12 scroll-mt-4">
        <PlanchesJours aujourdhui={aujourdhui} modele={{ id: 'cep', libelle: 'CEP', fournisseur: 'ECMWF' }} jours={{}} modelesChoix={MODELES_PLANCHE} zoneInitiale={`dep:${DEPARTEMENT}`} departInitial={2} logoInitial="pays-catalan-hd" styleInitial="mediterranee-sauge" lienVers={{ ancre: 'planche-champs', texte: '🎨 Cartes en couleurs (maxi, mini, pluie, rafales) ↓' }} typoInitiale="facebook" />
      </div>

      <div id="tramontane" className="mt-12 scroll-mt-4">
        <PlancheTramontane aujourdhui={aujourdhui} departement={DEPARTEMENT} />
      </div>

      <div id="pluie" className="mt-12 scroll-mt-4">
        <PluieCumuls departement={DEPARTEMENT} />
      </div>

      <div className="mt-12">
        <PlancheChamps aujourdhui={aujourdhui} departement={DEPARTEMENT} />
      </div>

      <h2 id="infos" className="mt-12 scroll-mt-4 text-2xl font-extrabold">
        Cartes infos du département
      </h2>
      <div className="mt-6">
        <CartesInfo aujourdhui={aujourdhui} departementInitial={DEPARTEMENT} />
      </div>

      <h2 id="animation-releves" className="mt-12 scroll-mt-4 text-2xl font-extrabold">
        Animation des relevés : Pyrénées-Orientales
      </h2>
      <p className="mt-2 max-w-3xl text-muted">
        Températures, rafales ou pluie relevées heure par heure dans les stations Météo-France du département, sur les 6 à 48 dernières heures. Export en GIF ou en vidéo MP4.
      </p>
      <div className="mt-6">
        <AnimationReleves departementImpose={DEPARTEMENT} />
      </div>

      <h2 id="animation" className="mt-12 scroll-mt-4 text-2xl font-extrabold">
        Animations pluie, vent et températures : Pyrénées-Orientales
      </h2>
      <p className="mt-2 max-w-3xl text-muted">
        Sur 1 à 5 jours, d&apos;après {infos.libelle} ({infos.fournisseur}) ; la zone se règle sur le département, l&apos;Occitanie ou la France. Export en GIF ou en vidéo MP4.
      </p>
      <nav aria-label="Modèle des animations" className="mt-4 flex flex-wrap gap-2">
        {MODELES_ANIMATION.map((id) => {
          const m = MODELES.find((x) => x.id === id)!;
          return (
            <Link
              key={id}
              prefetch={false}
              href={`/outils/pyrenees-orientales/?modele=${id}#animation`}
              aria-current={id === modele ? 'page' : undefined}
              className={`rounded-full border px-4 py-1.5 text-sm font-semibold ${id === modele ? 'border-primary bg-primary text-white' : 'border-border bg-surface'}`}
            >
              {m.libelle} ({m.fournisseur})
            </Link>
          );
        })}
      </nav>
      {animation ? (
        <AnimationsMeteo aujourdhui={aujourdhui} modele={{ id: modele, libelle: infos.libelle, fournisseur: infos.fournisseur }} donnees={animation} zoneInitiale={`dep:${DEPARTEMENT}`} />
      ) : (
        <p role="alert" className="mt-6 rounded-lg border border-border bg-surface p-4 text-danger">
          Animations momentanément indisponibles. Réessayez dans quelques minutes.
        </p>
      )}

      <h2 id="bilan" className="mt-12 scroll-mt-4 text-2xl font-extrabold">
        Bilan du mois
      </h2>
      <BilanMoisPlanche />
    </>
  );
}
