import type { Metadata } from 'next';
import Le66 from '@/components/carte-meteo/Le66';

export const metadata: Metadata = {
  title: 'Le 66 en chiffres : extrêmes et classements météo du jour',
  description: 'Commune la plus chaude, la plus froide, la plus ventée des Pyrénées-Orientales : classements du jour, visuels et textes prêts à publier.',
  alternates: { canonical: '/outils/le-66-en-chiffres/' },
};

export default function PageLe66() {
  return (
    <>
      <h1 className="text-3xl font-extrabold">Le 66 en chiffres</h1>
      <p className="mt-2 max-w-3xl text-muted">Qui a eu le plus chaud, le plus froid, le plus de vent ? Les relevés des stations de Météo-France dans les Pyrénées-Orientales, en visuels prêts à publier.</p>
      <div className="mt-6"><Le66 /></div>
    </>
  );
}
