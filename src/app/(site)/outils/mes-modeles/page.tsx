import type { Metadata } from 'next';
import MesModeles from '@/components/studio/MesModeles';

export const metadata: Metadata = {
  title: 'Mes modèles et productions',
  description: 'Modèles de réglages (territoire, logo, format) et historique des images et vidéos téléchargées depuis les outils.',
  alternates: { canonical: '/outils/mes-modeles/' },
  robots: { index: false },
};

export default function PageMesModeles() {
  return (
    <>
      <h1 className="text-3xl font-extrabold">Mes modèles et productions</h1>
      <p className="mb-6 mt-2 max-w-3xl text-muted">Vos réglages habituels par journal ou par réseau, à appliquer d’un clic, et la liste de ce que vous avez téléchargé.</p>
      <MesModeles />
    </>
  );
}
