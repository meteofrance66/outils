import type { Metadata } from 'next';
import OmbresEurope from '@/components/ombres/OmbresEurope';
import { aujourdhuiParis } from '@/lib/carte-meteo/previsions-modeles';

export const revalidate = 900;

export const metadata: Metadata = {
  title: 'Longueur des ombres en Europe, heure par heure',
  description: 'Carte animée de la longueur de votre ombre dans les villes d’Europe et de France, heure par heure et à la date choisie : lever, coucher, jour et nuit. Export en JPG, MP4 et GIF.',
  alternates: { canonical: '/outils/ombres-europe/' },
};

export default function PageOmbres() {
  return (
    <>
      <h1 className="text-3xl font-extrabold">Longueur des ombres en Europe</h1>
      <p className="mt-2 max-w-3xl text-muted">La longueur de votre ombre au fil de la journée, ville par ville, à la date de votre choix. Plus le soleil est bas, plus l’ombre s’allonge.</p>
      <OmbresEurope aujourdhui={aujourdhuiParis()} />
      <section className="prose-tool mt-10 max-w-3xl text-sm">
        <h2>À savoir</h2>
        <ul>
          <li><strong>Calcul</strong> : position du soleil d’après les équations astronomiques du NOAA. Longueur de l’ombre = taille ÷ tangente de la hauteur du soleil.</li>
          <li><strong>Terrain plat</strong> : une pente, une montagne ou un immeuble change l’ombre, et l’heure où le soleil apparaît.</li>
          <li><strong>Sur la carte</strong>, l’ombre pointe dans sa vraie direction. Au-delà d’environ quatre fois la taille de la personne, son dessin ne s’allonge plus : lisez le chiffre.</li>
          <li><strong>Heures</strong> : toutes à l’heure de Paris, même pour les villes d’un autre fuseau.</li>
        </ul>
      </section>
    </>
  );
}
