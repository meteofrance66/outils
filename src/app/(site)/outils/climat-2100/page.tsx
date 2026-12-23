import type { Metadata } from 'next';
import Climat2100 from '@/components/climat-2100/Climat2100';

const TITRE = 'Ma commune en 2100';
export const metadata: Metadata = {
  title: `${TITRE} : chaleur, pluie, sécheresse et feux`,
  description: 'Le climat de votre commune en 2030, 2050 et 2100, comparé à 1976-2005 : chaleur, pluie, sécheresse et risque de feux, d’après les projections DRIAS de Météo-France. Export en image.',
  alternates: { canonical: '/outils/climat-2100/' },
};

export default function PageClimat2100() {
  return (
    <>
      <h1 className="text-3xl font-extrabold">{TITRE}</h1>
      <p className="mt-2 max-w-3xl text-muted">Choisissez un thème et une commune : l’image compare le climat de 1976-2005 à celui de 2030, 2050 et 2100, prête à publier.</p>
      <div className="mt-6">
        <Climat2100 />
      </div>
      <section className="prose-tool mt-10 max-w-3xl text-sm">
        <h2>Méthode</h2>
        <ul>
          <li>
            <strong>Données</strong> : projections DRIAS TRACC-2023 de Météo-France, médiane des modèles, grille de 8 km. Chaque commune prend la valeur du point de grille le plus proche : deux communes voisines peuvent donc avoir les mêmes chiffres.
          </li>
          <li>
            <strong>Trajectoire</strong> : la France se réchauffe de 2°C en 2030, 2,7°C en 2050 et 4°C en 2100, par rapport à l’ère préindustrielle. Les écarts affichés sont calculés par rapport à 1976-2005.
          </li>
          <li>
            <strong>Sol sec</strong> : indice d’humidité des sols inférieur à 0,4. <strong>Risque élevé de feux</strong> : indice forêt météo supérieur à 40. C’est un risque lié à la météo, pas un nombre d’incendies.
          </li>
          <li>Ce sont des tendances sur le climat, pas la prévision d’une année donnée. En montagne, l’altitude du point de grille peut différer de celle du village.</li>
        </ul>
      </section>
    </>
  );
}
