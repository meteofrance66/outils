import type { Metadata } from 'next';
import Neige3D from '@/components/neige-3d/Neige3D';

export const metadata: Metadata = {
  title: 'Neige en 3D : les Pyrénées, du Pays basque à la Méditerranée',
  description:
    'La neige au sol et la neige prévue sur les Pyrénées en 3D : Pays basque, Ossau, Tourmalet, Cauterets, Saint-Lary, Luchon, Couserans, Haute-Ariège, Cerdagne, Capcir, Canigou. Prévisions AROME et ARPEGE de Météo-France, export en JPG, MP4 et GIF.',
  alternates: { canonical: '/outils/neige-3d/' },
};

export default function PageNeige3D() {
  return (
    <>
      <h1 className="text-3xl font-extrabold">Neige en 3D : les Pyrénées</h1>
      <p className="mt-2 max-w-3xl text-muted">La neige au sol et la neige prévue, heure par heure, sur le vrai relief des Pyrénées. Tournez la montagne, puis publiez l’image, la vidéo ou le GIF.</p>
      <Neige3D />
      <section className="prose-tool mt-10 max-w-3xl text-sm">
        <h2>À savoir</h2>
        <ul>
          <li><strong>Neige au sol : une estimation.</strong> Elle part de l’analyse quotidienne de Météo-France (chaîne SIM, carrés de 8 km), adaptée à l’altitude et corrigée par les hauteurs que mesurent les stations. L’épaisseur change beaucoup selon le vent, l’ombre et la pente.</li>
          <li><strong>Neige prévue</strong> : modèles AROME et ARPEGE de Météo-France, 1 mm d’eau compté pour 1 cm de neige. La fonte est calculée au-dessus de 0 °C.</li>
          <li><strong>Pistes de ski</strong> : la neige de culture et le damage ne sont pas comptés. Voyez le bulletin de la station.</li>
          <li><strong>Ne remplace pas le bulletin d’avalanche</strong> de Météo-France.</li>
          <li><strong>Images</strong> : photographies aériennes © IGN ; relief accentué pour rester lisible.</li>
        </ul>
      </section>
    </>
  );
}
