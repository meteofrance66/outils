import type { Metadata } from 'next';
import Link from 'next/link';
import SearchBox from '@/components/SearchBox';
import { ToolGrid } from '@/components/ToolCard';
import { toSearchItem } from '@/lib/tools/registry';
import { listEnabledTools } from '@/lib/tools/resolve';

export const revalidate = 3600;
export const metadata: Metadata = {
  title: 'Tous les outils météo, assurance, climat et BTP',
  description: 'Liste de tous les calculateurs et convertisseurs gratuits : pluie, vent, orage, température, grêle, tempête, assurance, intempéries BTP.',
  alternates: { canonical: '/outils/tous/' },
};

export default async function AllTools() {
  const tools = await listEnabledTools();
  return (
    <>
      <h1 className="text-3xl font-extrabold">Tous les outils</h1>
      <div className="mt-6 max-w-2xl"><SearchBox items={tools.map(toSearchItem)} /></div>
      <Link
        href="/outils/carte-meteo/carte-au-choix/"
        className="mt-8 flex items-center gap-4 rounded-2xl border-2 border-primary bg-primary/10 p-5 transition-shadow hover:shadow-lg"
      >
        <span aria-hidden className="text-5xl">🔎</span>
        <span>
          <strong className="block text-xl leading-snug">Une carte au choix</strong>
          <span className="mt-1 block text-muted">Toutes les infos sur une carte de France, d&apos;une région ou d&apos;un département : cherchez le thème (maxi, pluie, rafales, neige, orages…), export en JPG.</span>
        </span>
      </Link>
      <Link
        href="/outils/carte-meteo/tendances-par-theme/"
        className="mt-4 flex items-center gap-4 rounded-2xl border-2 border-primary bg-primary/10 p-5 transition-shadow hover:shadow-lg"
      >
        <span aria-hidden className="text-5xl">🗺️</span>
        <span>
          <strong className="block text-xl leading-snug">Cartes de tendance par thème</strong>
          <span className="mt-1 block text-muted">Pluie, rafales, maxi, mini et neige sur 2, 4, 6… 16 jours : huit cartes de France par thème, export en JPG.</span>
        </span>
      </Link>
      <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <li>
          <Link href="/outils/carte-meteo/" className="card flex h-full gap-3 p-4 transition-shadow hover:shadow-md">
            <span aria-hidden className="text-3xl">🗺️</span>
            <span>
              <strong className="block leading-snug">Carte météo France</strong>
              <span className="mt-1 block text-sm text-muted">
                Carte des températures mini/maxi par région ou département, export en JPG.
              </span>
            </span>
          </Link>
        </li>
        <li>
          <Link href="/outils/pyrenees-orientales/" className="card flex h-full gap-3 p-4 transition-shadow hover:shadow-md">
            <span aria-hidden className="text-3xl">🏔️</span>
            <span>
              <strong className="block leading-snug">Pyrénées-Orientales (66)</strong>
              <span className="mt-1 block text-sm text-muted">
                Cartes, planche par jour, tableau, cartes infos et animations pluie, vent et températures du département, sur une page.
              </span>
            </span>
          </Link>
        </li>
        <li>
          <Link href="/outils/carte-meteo/16-jours/" className="card flex h-full gap-3 p-4 transition-shadow hover:shadow-md">
            <span aria-hidden className="text-3xl">📅</span>
            <span>
              <strong className="block leading-snug">Cartes météo à 16 jours</strong>
              <span className="mt-1 block text-sm text-muted">
                Les 16 cartes de France du CEP (ou de GFS) jour par jour, sur une seule page.
              </span>
            </span>
          </Link>
        </li>
        <li>
          <Link href="/outils/carte-meteo/tendances/" className="card flex h-full gap-3 p-4 transition-shadow hover:shadow-md">
            <span aria-hidden className="text-3xl">📈</span>
            <span>
              <strong className="block leading-snug">Planches tendances 2 à 16 jours</strong>
              <span className="mt-1 block text-sm text-muted">
                Pluie, rafales, maxi, mini ou neige sur 2, 4, 6… 16 jours : huit cartes de France avec le temps dominant en pictos.
              </span>
            </span>
          </Link>
        </li>
        <li>
          <Link href="/outils/carte-meteo-info/" className="card flex h-full gap-3 p-4 transition-shadow hover:shadow-md">
            <span aria-hidden className="text-3xl">📊</span>
            <span>
              <strong className="block leading-snug">Cartes infos météo</strong>
              <span className="mt-1 block text-sm text-muted">
                Toutes les cartes par thème (pluie, rafales, orages, neige…) et les bilans des stations, France, régions, départements.
              </span>
            </span>
          </Link>
        </li>
        <li>
          <Link href="/outils/previsions-saisonnieres/" className="card flex h-full gap-3 p-4 transition-shadow hover:shadow-md">
            <span aria-hidden className="text-3xl">🗓️</span>
            <span>
              <strong className="block leading-snug">Prévisions saisonnières</strong>
              <span className="mt-1 block text-sm text-muted">
                Cartes de l&apos;Occitanie et tableau des écarts de température et de pluie à 8 semaines et 9 mois (CFSv2), export en JPG.
              </span>
            </span>
          </Link>
        </li>
        <li>
          <Link href="/outils/temperatures-en-direct/" className="card flex h-full gap-3 p-4 transition-shadow hover:shadow-md">
            <span aria-hidden className="text-3xl">🌡️</span>
            <span>
              <strong className="block leading-snug">Températures en direct</strong>
              <span className="mt-1 block text-sm text-muted">
                Relevés de toutes les stations Météo-France, record du mois et record absolu de chaque station, records battus aujourd&apos;hui.
              </span>
            </span>
          </Link>
        </li>
        <li>
          <Link href="/outils/animation-releves/" className="card flex h-full gap-3 p-4 transition-shadow hover:shadow-md">
            <span aria-hidden className="text-3xl">🎞️</span>
            <span>
              <strong className="block leading-snug">Animation des relevés</strong>
              <span className="mt-1 block text-sm text-muted">
                Températures, rafales ou pluie relevées heure par heure sur 6 à 48 h, valeur de chaque station, export GIF ou MP4.
              </span>
            </span>
          </Link>
        </li>
        <li>
          <Link href="/outils/actu/" className="card flex h-full gap-3 p-4 transition-shadow hover:shadow-md">
            <span aria-hidden className="text-3xl">📱</span>
            <span>
              <strong className="block leading-snug">Actu : affiche des températures et radar</strong>
              <span className="mt-1 block text-sm text-muted">
                Visuels prêts pour les réseaux : températures observées et radar de la pluie (image, vidéo MP4, GIF), par France, région ou département, en 4:5, 16:9, 9:16 et presse imprimée.
              </span>
            </span>
          </Link>
        </li>
        <li>
          <Link href="/outils/observations-en-direct/" className="card flex h-full gap-3 p-4 transition-shadow hover:shadow-md">
            <span aria-hidden className="text-3xl">📡</span>
            <span>
              <strong className="block leading-snug">Observations en direct</strong>
              <span className="mt-1 block text-sm text-muted">
                Toutes les stations Météo-France : variation sur 24 h, humidex, ressenti, mini et maxi sur 12 et 24 h, pluie, rafales, pression, humidité, soleil.
              </span>
            </span>
          </Link>
        </li>
        <li>
          <Link href="/outils/releves-en-direct/" className="card flex h-full gap-3 p-4 transition-shadow hover:shadow-md">
            <span aria-hidden className="text-3xl">🗂️</span>
            <span>
              <strong className="block leading-snug">Relevés en direct : le super tableau</strong>
              <span className="mt-1 block text-sm text-muted">
                Toutes les stations Météo-France dans un seul tableau : températures, pluie, rafales, pression, humidité, records de pluie. Tri, recherche, export CSV.
              </span>
            </span>
          </Link>
        </li>
        <li>
          <Link href="/outils/records-temperature/" className="card flex h-full gap-3 p-4 transition-shadow hover:shadow-md">
            <span aria-hidden className="text-3xl">🌡️</span>
            <span>
              <strong className="block leading-snug">Records de température en direct</strong>
              <span className="mt-1 block text-sm text-muted">
                Stations qui battent un record de chaleur, de froid ou de nuit tropicale (absolu, du mois, du jour), France entière, archives jour par jour, records menacés demain et après-demain, export en JPG.
              </span>
            </span>
          </Link>
        </li>
        <li>
          <Link href="/outils/nuits-tropicales/" className="card flex h-full gap-3 p-4 transition-shadow hover:shadow-md">
            <span aria-hidden className="text-3xl">🌙</span>
            <span>
              <strong className="block leading-snug">Nuits tropicales</strong>
              <span className="mt-1 block text-sm text-muted">
                Nombre de nuits à 20°C et plus cette année, station par station, évolution depuis 1950 et historique de chaque station.
              </span>
            </span>
          </Link>
        </li>
        <li>
          <Link href="/outils/calendrier-inondations/" className="card flex h-full gap-3 p-4 transition-shadow hover:shadow-md">
            <span aria-hidden className="text-3xl">🌊</span>
            <span>
              <strong className="block leading-snug">Le calendrier des inondations</strong>
              <span className="mt-1 block text-sm text-muted">
                Mois où débutent le plus souvent les inondations reconnues en catastrophe naturelle, département par département, depuis 1982 (base GASPAR).
              </span>
            </span>
          </Link>
        </li>
        <li>
          <Link href="/outils/probabilite-neige/" className="card flex h-full gap-3 p-4 transition-shadow hover:shadow-md">
            <span aria-hidden className="text-3xl">❄️</span>
            <span>
              <strong className="block leading-snug">Probabilité de neige en %</strong>
              <span className="mt-1 block text-sm text-muted">
                Le risque de neige jour par jour sur 10 jours, en France et en Europe, d’après les 50 simulations du CEP. Carte et tableau en image.
              </span>
            </span>
          </Link>
        </li>
        <li>
          <Link href="/outils/neige-3d/" className="card flex h-full gap-3 p-4 transition-shadow hover:shadow-md">
            <span aria-hidden className="text-3xl">🏔️</span>
            <span>
              <strong className="block leading-snug">Neige en 3D : PO, Aude, Ariège</strong>
              <span className="mt-1 block text-sm text-muted">La neige au sol et la neige prévue sur le relief en 3D, station par station. Image, vidéo MP4 et GIF.</span>
            </span>
          </Link>
        </li>
        <li>
          <Link href="/outils/ombres-europe/" className="card flex h-full gap-3 p-4 transition-shadow hover:shadow-md">
            <span aria-hidden className="text-3xl">🧍</span>
            <span>
              <strong className="block leading-snug">Longueur des ombres en Europe</strong>
              <span className="mt-1 block text-sm text-muted">Votre ombre heure par heure, du lever au coucher du soleil, à la date choisie. Image, vidéo MP4 et GIF.</span>
            </span>
          </Link>
        </li>
        <li>
          <Link href="/outils/coefficients-maree/" className="card flex h-full gap-3 p-4 transition-shadow hover:shadow-md">
            <span aria-hidden className="text-3xl">🌊</span>
            <span>
              <strong className="block leading-snug">Coefficients de marée</strong>
              <span className="mt-1 block text-sm text-muted">Carte de France du jour, horaires des pleines mers dans 14 ports et prochaines grandes marées.</span>
            </span>
          </Link>
        </li>
        <li>
          <Link href="/outils/neige-france/" className="card flex h-full gap-3 p-4 transition-shadow hover:shadow-md">
            <span aria-hidden className="text-3xl">🏔️</span>
            <span>
              <strong className="block leading-snug">La neige en France depuis 1958</strong>
              <span className="mt-1 block text-sm text-muted">
                Dernière neige de chaque lieu et surface enneigée, jour après jour : France, régions, départements, pourtour méditerranéen (Météo-France, SIM2), en image et en vidéo.
              </span>
            </span>
          </Link>
        </li>
        <li>
          <Link href="/outils/neige-noel/" className="card flex h-full gap-3 p-4 transition-shadow hover:shadow-md">
            <span aria-hidden className="text-3xl">🎄</span>
            <span>
              <strong className="block leading-snug">Neige à Noël depuis 1958</strong>
              <span className="mt-1 block text-sm text-muted">
                À quand remonte le dernier Noël blanc chez vous ? La neige du 25 décembre, année par année, en image et en vidéo (Météo-France, SIM2).
              </span>
            </span>
          </Link>
        </li>
        <li>
          <Link href="/outils/vagues-chaleur-froid/" className="card flex h-full gap-3 p-4 transition-shadow hover:shadow-md">
            <span aria-hidden className="text-3xl">🌡️</span>
            <span>
              <strong className="block leading-snug">Vagues de chaleur et de froid depuis 1958</strong>
              <span className="mt-1 block text-sm text-muted">
                Chaque vague de chaleur et de froid de votre commune, année par année : plus la bulle est grosse, plus la vague est longue et intense (Météo-France, SIM2). En image et en vidéo.
              </span>
            </span>
          </Link>
        </li>
        <li>
          <Link href="/outils/gelees-et-canicules/" className="card flex h-full gap-3 p-4 transition-shadow hover:shadow-md">
            <span aria-hidden className="text-3xl">❄️</span>
            <span>
              <strong className="block leading-snug">Gelées, nuits tropicales et canicules depuis 1959</strong>
              <span className="mt-1 block text-sm text-muted">
                Jours de gel, nuits tropicales, fortes chaleurs, canicules, records de l’année et réchauffement de votre commune, année par année (Météo-France, SIM2). En image et en vidéo.
              </span>
            </span>
          </Link>
        </li>
        <li>
          <Link href="/outils/pluies-et-secheresses/" className="card flex h-full gap-3 p-4 transition-shadow hover:shadow-md">
            <span aria-hidden className="text-3xl">🌧️</span>
            <span>
              <strong className="block leading-snug">Pluies et sécheresses depuis 1959</strong>
              <span className="mt-1 block text-sm text-muted">
                Pluie de l’année, fortes pluies, jour le plus arrosé, jours sans pluie et sécheresse des sols de votre commune, année par année (Météo-France, SIM2). En image et en vidéo.
              </span>
            </span>
          </Link>
        </li>
        <li>
          <Link href="/outils/climat-2100/" className="card flex h-full gap-3 p-4 transition-shadow hover:shadow-md">
            <span aria-hidden className="text-3xl">🔮</span>
            <span>
              <strong className="block leading-snug">Ma commune en 2100</strong>
              <span className="mt-1 block text-sm text-muted">
                Chaleur, pluie, sécheresse et risque de feux de votre commune en 2030, 2050 et 2100, comparés à 1976-2005 (Météo-France, DRIAS). En image.
              </span>
            </span>
          </Link>
        </li>
        <li>
          <Link href="/outils/temperature-mondiale/" className="card flex h-full gap-3 p-4 transition-shadow hover:shadow-md">
            <span aria-hidden className="text-3xl">🌍</span>
            <span>
              <strong className="block leading-snug">Température mondiale depuis 1850</strong>
              <span className="mt-1 block text-sm text-muted">
                Le réchauffement du globe année par année (HadCRUT5, Met Office), en écart à 1850-1900, avec la prévision du Met Office pour l’année qui vient. En image et en vidéo.
              </span>
            </span>
          </Link>
        </li>
        <li>
          <Link href="/outils/eau-qui-manque/" className="card flex h-full gap-3 p-4 transition-shadow hover:shadow-md">
            <span aria-hidden className="text-3xl">🚱</span>
            <span>
              <strong className="block leading-snug">L’eau qui manque</strong>
              <span className="mt-1 block text-sm text-muted">
                Jours sous restriction d’eau, commune par commune, depuis 2017 : seuil, ressources et période au choix, d’après l’historique VigiEau.
              </span>
            </span>
          </Link>
        </li>
        <li>
          <Link href="/outils/dicrim/" className="card flex h-full gap-3 p-4 transition-shadow hover:shadow-md">
            <span aria-hidden className="text-3xl">📄</span>
            <span>
              <strong className="block leading-snug">Risques majeurs : l’information communale est-elle renseignée ?</strong>
              <span className="mt-1 block text-sm text-muted">
                Commune par commune, ce que la base nationale GASPAR enregistre du DICRIM (document d’information communal sur les risques majeurs).
              </span>
            </span>
          </Link>
        </li>
        <li>
          <Link href="/outils/graph/" className="card flex h-full gap-3 p-4 transition-shadow hover:shadow-md">
            <span aria-hidden className="text-3xl">📈</span>
            <span>
              <strong className="block leading-snug">Graph : ITN, températures, pluie</strong>
              <span className="mt-1 block text-sm text-muted">
                Indicateur thermique national (estimé) et graphiques de température et de pluie par région et département, écart à la normale, export en JPG.
              </span>
            </span>
          </Link>
        </li>
      </ul>
      <div className="mt-8"><ToolGrid tools={tools} /></div>
    </>
  );
}
