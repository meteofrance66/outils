import type { Metadata } from 'next';
import Link from 'next/link';
import StudioPresse from '@/components/carte-meteo/StudioPresse';

export const metadata: Metadata = {
  title: 'Studio Presse Alertes-Météo : les sujets météo du jour',
  description: 'Tableau de bord des sujets météo du jour : chiffres, records battus ou possibles, écarts à la normale, cartes prêtes à publier, pour la France, une région ou un département.',
  alternates: { canonical: '/outils/studio-presse/' },
};

export default function PageStudioPresse() {
  return (
    <>
      <h1 className="text-3xl font-extrabold">Studio Presse Alertes-Météo</h1>
      <p className="mt-2 flex flex-wrap items-center gap-3 text-muted">
        Les sujets météo du jour, classés, avec leur carte et leur texte.
        <Link href="/outils/actu/" className="rounded-lg border border-border px-3 py-1.5 text-sm font-semibold text-text">
          Toutes les affiches (Actu)
        </Link>
      </p>
      <div className="mt-6">
        <StudioPresse />
      </div>
    </>
  );
}
