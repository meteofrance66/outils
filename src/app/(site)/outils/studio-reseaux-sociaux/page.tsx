import type { Metadata } from 'next';
import StudioReseaux from '@/components/carte-meteo/StudioReseaux';

export const metadata: Metadata = {
  title: 'Studio réseaux sociaux : les idées de posts météo du jour',
  description: 'Chaque jour, des idées de posts météo prêtes à publier pour les Pyrénées-Orientales, la France et le monde : texte à copier, version courte, visuel et conseil de publication.',
  alternates: { canonical: '/outils/studio-reseaux-sociaux/' },
};

export default function PageStudioReseaux() {
  return (
    <>
      <h1 className="text-3xl font-extrabold">Studio réseaux sociaux</h1>
      <p className="mt-2 max-w-3xl text-muted">Chaque jour, des idées de posts météo pour les Pyrénées-Orientales, la France et le monde. Le texte est prêt : copiez, ajoutez le visuel, publiez.</p>
      <div className="mt-6">
        <StudioReseaux />
      </div>
    </>
  );
}
