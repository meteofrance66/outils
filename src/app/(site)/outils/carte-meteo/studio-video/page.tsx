import type { Metadata } from 'next';
import StudioVideo from '@/components/carte-meteo/StudioVideo';

export const metadata: Metadata = {
  title: 'Studio vidéo météo : montage avec bandeau, transitions et voix off',
  description:
    'Montage de vidéos météo à partir de vos cartes, animations et vidéos : couverture, séquences, conclusion, bandeau permanent en 4 styles, transitions, voix off, musique et jingles. Export MP4 Full HD ou 4K en 16:9, 9:16, 1:1 et 4:5.',
  alternates: { canonical: '/outils/carte-meteo/studio-video/' },
};

export default function PageStudioVideo() {
  return (
    <>
      <h1 className="text-3xl font-extrabold">Studio vidéo météo</h1>
      <p className="mt-2 max-w-3xl text-muted">
        Glissez vos cartes, animations (GIF) et vidéos : chacune devient une séquence. Réglez les titres du bandeau, les transitions et la voix off, puis exportez en MP4.
        Les fichiers restent sur cet ordinateur ; le projet (sans les fichiers) s&apos;enregistre dans ce navigateur et en JSON.
      </p>
      <div className="mt-6">
        <StudioVideo />
      </div>
    </>
  );
}
