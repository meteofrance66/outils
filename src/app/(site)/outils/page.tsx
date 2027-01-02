import type { Metadata } from 'next';
import Link from 'next/link';
import StudioPresse from '@/components/carte-meteo/StudioPresse';
import AlertesDuJour from '@/components/studio/AlertesDuJour';
import AlerteThermique from '@/components/studio/AlerteThermique';
import SuiteAccueil from '@/components/studio/TableauDeBord';
import { lienDossier, THEMES_DOSSIER_NOMS } from '@/lib/carte-meteo/dossiers-themes';

export const metadata: Metadata = {
  title: 'Studio Presse Alertes-Météo : alertes et sujets météo du jour',
  description: 'Les alertes en cours, puis les sujets météo du jour : chiffres, records battus ou possibles, écarts à la normale, cartes prêtes à publier, pour la France, une région ou un département.',
  alternates: { canonical: '/outils/' },
};

/**
 * Page unique des outils : les alertes d'abord (vigilance Météo-France), puis le Studio Presse complet, puis les idées, les outils
 * récents et les familles. L'ancienne adresse /outils/studio-presse/ y renvoie (next.config) ; la liste de tous les outils est à /outils/tous/.
 */
export default function Page() {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-extrabold">Studio Presse Alertes-Météo</h1>
        <Link href="/outils/actu/" className="rounded-lg border border-border px-3 py-1.5 text-sm font-semibold">
          Toutes les affiches (Actu)
        </Link>
      </div>
      {/* Tout en haut : les dossiers complets d'un épisode (cartes de la période, modèles comparés, ce qu'il faut retenir). */}
      <nav aria-label="Dossiers complets" className="-mt-3 flex flex-wrap items-center gap-2">
        <span className="text-sm font-bold">🗂️ Dossiers complets :</span>
        {THEMES_DOSSIER_NOMS.map(([id, nom]) => (
          <Link key={id} href={lienDossier(id)} className="rounded-full border-2 border-brand/30 bg-surface px-3 py-1 text-sm font-semibold hover:border-brand">
            {nom}
          </Link>
        ))}
      </nav>
      <AlertesDuJour />
      <AlerteThermique />
      <StudioPresse />
      <SuiteAccueil />
    </div>
  );
}
