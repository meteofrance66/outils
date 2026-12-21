import type { Metadata } from 'next';
import JsonLd from '@/components/JsonLd';
import NeigeFrance from '@/components/neige-france/NeigeFrance';
import { SITE_URL } from '@/lib/config';

export const metadata: Metadata = {
  title: 'La neige en France depuis 1958 : la dernière neige de chaque lieu, jour après jour',
  description:
    'Carte animée de la neige en France, jour par jour depuis 1958, d’après la réanalyse SIM2 de Météo-France (maille 8 km) : neige du jour, ancienneté de la dernière neige, lieux sans neige depuis dix ans, surface enneigée et moyenne de chaque hiver. Export en image et en vidéo MP4.',
  alternates: { canonical: '/outils/neige-france/' },
};

export default function PageNeigeFrance() {
  return (
    <>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'WebApplication',
          name: 'La neige en France depuis 1958',
          url: `${SITE_URL}/outils/neige-france/`,
          applicationCategory: 'UtilitiesApplication',
          operatingSystem: 'Web',
          inLanguage: 'fr-FR',
          isAccessibleForFree: true,
          description: 'Dernière neige de chaque maille de 8 km en France, jour après jour depuis 1958, d’après la réanalyse SIM2 de Météo-France.',
        }}
      />
      <h1 className="text-3xl font-extrabold">La neige en France depuis 1958</h1>
      <p className="mt-2 max-w-3xl text-muted">
        Chaque maille de 8 km garde la date de sa dernière neige. En blanc, la neige du jour ; du bleu glacé au gris, une dernière neige de plus en plus ancienne ; en ambre, aucune neige depuis dix ans.
        Choisissez la France, une région, un département ou le pourtour méditerranéen, lancez la lecture ou prenez un jour, puis exportez l’image ou la vidéo.
      </p>

      <div className="mt-6">
        <NeigeFrance />
      </div>

      <section className="prose-tool mt-10 max-w-3xl text-sm">
        <h2>Méthode</h2>
        <ul>
          <li>
            <strong>Source</strong> : réanalyse SIM2 de Météo-France (chaîne Safran-Isba-Modcou), données quotidiennes sur 9 892 mailles de 8 km couvrant la métropole et la Corse, depuis le 1er janvier 1958,
            publiées sur data.gouv.fr sous Licence Ouverte 2.0.
          </li>
          <li>
            <strong>Neige un jour donné</strong> : au moins 1 cm de neige au sol à un moment de la journée (HTEURNEIGEX ; moins de 10 cm par plus de 5°C de moyenne ne comptent pas, le modèle garde parfois une pellicule sous la pluie), ou une chute d’au moins 2 mm d’eau en neige (environ 2 cm) par une température moyenne d’au plus 1,5°C. Ces chutes qui ne tiennent pas au sol datent la dernière neige, sans compter dans la surface enneigée. La couleur ambre n’apparaît qu’à partir de 1968 : il faut dix
            ans de recul pour savoir qu’un lieu n’a pas vu de neige depuis dix ans.
          </li>
          <li>
            <strong>Surface enneigée</strong> : somme, sur toutes les mailles, de la part de maille couverte par la neige (SNOW_FRAC) multipliée par sa surface (64 km²). Le pourcentage est rapporté à la
            superficie de la France métropolitaine, Corse comprise (543 940 km²). Les barres du graphique sont la moyenne de chaque hiver, du 1er septembre au 31 août.
          </li>
          <li>
            <strong>Régions, départements et pourtour méditerranéen</strong> : la surface enneigée y est celle des mailles ayant eu au moins 1 cm de neige au sol dans la journée, chacune comptée pour sa part située dans la zone. Ce
            calcul diffère de celui de la France entière : les surfaces des régions ne s’additionnent pas exactement. Un petit département ne compte que quelques mailles.
          </li>
          <li>
            <strong>Dessin de la carte</strong> : les limites entre les mailles de 8 km sont lissées, puis suivent le relief (altitude au pas d’environ 900 m) : au bord d’une zone enneigée, un versant garde sa
            neige un peu plus loin qu’un fond de vallée. C’est un habillage de la carte, les chiffres sont toujours calculés sur les mailles d’origine. Le format TikTok montre par défaut les mailles brutes, sans lissage (réglable), et signale les jours les plus enneigés de la période. En violet : pas encore dix ans de recul, aucune neige vue depuis janvier 1958.
          </li>
        </ul>
        <h2>Limites à connaître</h2>
        <ul>
          <li>
            SIM2 est un modèle nourri par les observations, pas un relevé : une neige très locale, ou tombée et fondue entre deux pas de calcul, peut manquer, et une maille de 8 km lisse le relief (une vallée
            et la crête voisine y ont la même valeur).
          </li>
          <li>Le réseau d’observations a changé depuis 1958 ; Météo-France le prend en compte, mais les premières décennies restent un peu moins sûres que les récentes.</li>
          <li>Les derniers mois sont mis à jour par Météo-France au fil de l’eau et peuvent encore être corrigés.</li>
        </ul>
        <p className="mt-4 text-xs text-muted">
          Source : Météo-France, réanalyse SIM2, Licence Ouverte Etalab 2.0, traitée par Alertes Météo. Contours : IGN Admin Express (Licence ouverte Etalab) et Natural Earth (domaine public).
        </p>
      </section>
    </>
  );
}
