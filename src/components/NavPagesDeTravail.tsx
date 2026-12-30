import Link from 'next/link';

/** Logo Météo Pays Catalan, devant les pages du 66 dans les menus. */
const LOGO_66 = '/logos/meteo-pays-catalan-hd.png';

export interface PageDeTravail {
  href: string;
  libelle: string;
  logo?: string;
}
export interface GroupeDePages {
  titre: string;
  logo?: string;
  /** Page du groupe elle-même (titre cliquable) ; sinon le groupe ne fait que replier ses liens. */
  href?: string;
  /** Rubrique d'alertes : titre en rouge dans le menu. */
  rouge?: boolean;
  pages: PageDeTravail[];
}

/** Tableaux des températures de deux journées, ouverts directement dans Actu. */
export const TABLEAUX_JOURS: { href: string; libelle: string; court: string; studio: 'tableau-j2-j1' | 'tableau-j1-j0' | 'deux-jours' }[] = [
  { href: '/outils/actu/?carte=tableau-j-2-j-1', libelle: '🌡️ T° J-2 et J-1 (avant-hier et hier)', court: 'J-2 et J-1 : avant-hier et hier', studio: 'tableau-j2-j1' },
  { href: '/outils/actu/?carte=tableau-j-1-j0', libelle: '🌡️ T° J-1 et J0 (hier et aujourd’hui)', court: 'J-1 et J0 : hier et aujourd’hui', studio: 'tableau-j1-j0' },
  { href: '/outils/actu/?carte=tableau-j0-j1', libelle: '🌡️ T° J0 et J+1 (aujourd’hui et le jour suivant)', court: 'J0 et J+1 : aujourd’hui et le jour suivant', studio: 'deux-jours' },
];

/** Cartes de prévision du Studio Presse, ouvertes directement depuis les menus. */
export const CARTES_PRATIQUES: PageDeTravail[] = [
  { href: '/outils/studio-presse/?carte=meteo-routes', libelle: '🚗 Météo des routes (verglas, brouillard, vent…)' },
  { href: '/outils/studio-presse/?carte=vacances-routes', libelle: '🧳 Départs et retours de vacances : la météo des routes' },
  { href: '/outils/studio-presse/?carte=brouillard', libelle: '🌫️ Brouillard : où verra-t-on mal ?' },
  { href: '/outils/studio-presse/?carte=activites', libelle: '🥾 Activités dehors (randonnée, vélo, linge…)' },
  { href: '/outils/studio-presse/?carte=abri-vent', libelle: '💨 Où s’abriter du vent ?' },
  { href: '/outils/studio-presse/?carte=temperature-mer', libelle: '🌊 Température de la mer' },
  { href: '/outils/studio-presse/?carte=vagues', libelle: '🏄 Hauteur des vagues, de Cerbère à Sète' },
  { href: '/outils/studio-presse/?carte=neige-semaine', libelle: '❄️ Probabilité qu’il neige cette semaine' },
  { href: '/outils/studio-presse/?carte=bulletin-neige', libelle: '🌨️ Bulletin « Neige possible » (zones, flux d’air, dépression)' },
  { href: '/outils/studio-presse/?carte=retro', libelle: '🕰️ Rétrospective : un épisode du passé (froid, canicule, pluie, neige)' },
  { href: '/outils/studio-presse/?carte=jours-sans-degel', libelle: '🧊 Jours sans dégel et jours de gel : 1961-1990 contre 1996-2025' },
  { href: '/outils/studio-presse/?carte=gelees-evolution', libelle: '🍂 Premières et dernières gelées : 1961-1990 contre 1996-2025' },
  { href: '/outils/studio-presse/?carte=pluies-extremes', libelle: '⛈️ Pluies extrêmes : 1961-1990 contre 1996-2025' },
  { href: '/outils/studio-presse/?carte=amplitude', libelle: '🌡️ Amplitude thermique d’hier' },
  { href: '/outils/studio-presse/?carte=contraste', libelle: '↕️ Contrastes de température d’hier' },
  { href: '/outils/studio-presse/?carte=quiz', libelle: '🧩 Quiz météo : questions puis réponses' },
  { href: '/outils/studio-presse/?carte=nouvel-an', libelle: '🎆 Le Nouvel An le plus perturbé depuis 1950 (et la prévision du prochain)' },
  { href: '/outils/studio-presse/?carte=el-nino', libelle: '🌊 El Niño dans le Pacifique (carte, prévision, depuis 1950, chez nous, épisodes marquants)' },
  { href: '/outils/studio-presse/?carte=neige-stations', libelle: '⛷️ Neige dans les stations de ski' },
  { href: '/outils/studio-presse/?carte=production-solaire', libelle: '☀️ Production solaire prévue' },
  { href: '/outils/studio-presse/?carte=production-eolienne', libelle: '⚡ Production éolienne prévue' },
  { href: '/outils/studio-presse/?carte=fissures', libelle: '🏚️ Fissures des maisons (sols argileux)' },
  { href: '/outils/studio-presse/?carte=surchauffe', libelle: '🥵 Surchauffe des logements' },
  { href: '/outils/studio-presse/?carte=confort-nuit', libelle: '😴 Dormir fenêtre ouverte ? Le confort de la nuit' },
  { href: '/outils/studio-presse/?carte=altitude-zero', libelle: '🏔️ À quelle altitude gèle-t-il ?' },
  { href: '/outils/studio-presse/?carte=pluie-365', libelle: '🌧️ Pluie totale en 365 jours' },
];

/** Pages de travail du site (outils de cartes, relevés et records), rangées en rubriques et sous-menus. */
export const GROUPES_DE_PAGES: GroupeDePages[] = [
  { titre: 'T° J-1 / J0', rouge: true, pages: TABLEAUX_JOURS.map(({ href, libelle }) => ({ href, libelle })) },
  {
    titre: 'Pyrénées-Orientales (66)',
    logo: LOGO_66,
    href: '/outils/pyrenees-orientales/',
    pages: [
      { href: '/outils/le-66-en-chiffres/', libelle: '🏆 Le 66 en chiffres : extrêmes et classements' },
      { href: '/outils/pyrenees-orientales/#carte', libelle: 'Carte du jour avec pictos' },
      { href: '/outils/pyrenees-orientales/#planche', libelle: 'Planche par jour et tableau' },
      { href: '/outils/pyrenees-orientales/#infos', libelle: 'Cartes infos du département' },
      { href: '/outils/pyrenees-orientales/#animation-releves', libelle: 'Relevés animés (observations)' },
      { href: '/outils/pyrenees-orientales/#animation', libelle: 'Animations pluie, vent, températures' },
      { href: '/outils/carte-meteo/bilan-mois/', libelle: 'Bilan du mois' },
      { href: '/outils/carte-meteo/video/', libelle: '🎬 Vidéo TikTok du week-end' },
      { href: '/outils/carte-meteo/video/?format=facebook&zone=66', libelle: '📘 Vidéo Facebook : Pyrénées-Orientales' },
      { href: '/outils/carte-meteo/video/?zone=66&special=montagne', libelle: '🏔️ Vidéo spéciale montagne : Pyrénées-Orientales' },
      { href: '/outils/carte-meteo/video/?zone=66&special=ete', libelle: '🏖️ Vidéo spéciale été : Pyrénées-Orientales' },
      { href: '/outils/carte-meteo/video/?zone=66&abonne=1', libelle: '🔔 Vidéo TikTok + Abonnez-vous : Pyrénées-Orientales' },
      { href: '/outils/carte-meteo/video/?zone=66&type=alerte', libelle: '⚠️ Vidéo TikTok alertes orange : Pyrénées-Orientales' },
      { href: '/outils/carte-meteo/video/?zone=66&type=tendance', libelle: '📈 Vidéo TikTok tendance : Pyrénées-Orientales' },
      { href: '/outils/carte-meteo/video/?zone=66&type=cartes', libelle: '🎨 Vidéo TikTok cartes en couleurs : Pyrénées-Orientales' },
      { href: '/outils/pyrenees-orientales/#planche-champs', libelle: '🎨 Cartes en couleurs (image) : Pyrénées-Orientales' },
      { href: '/outils/carte-meteo/studio-video/', libelle: '🎞️ Studio vidéo (montage)' },
      { href: '/outils/carte-meteo/carte-alerte/', libelle: '🚨 Alertes réseaux' },
    ],
  },
  {
    titre: 'Tab Val',
    pages: [{ href: '/outils/tab-val/', libelle: '📋 Tab Val : tableau à partir d’une liste de valeurs' }],
  },
  {
    titre: 'Cartes et prévisions',
    pages: [
      { href: '/outils/carte-meteo/carte-au-choix/', libelle: '🔎 Une carte au choix' },
      { href: '/outils/carte-meteo/', libelle: 'Carte météo (pictos)' },
      { href: '/outils/carte-meteo/16-jours/', libelle: 'Cartes à 16 jours' },
      { href: '/outils/carte-meteo/tendances/', libelle: 'Planches tendances' },
      { href: '/outils/carte-meteo/tendances-par-theme/', libelle: '🗺️ Tendances par thème' },
      { href: '/outils/carte-meteo-info/', libelle: 'Cartes infos' },
      { href: '/outils/carte-meteo-info/?cartes=europe', libelle: 'Europe : isobares' },
      { href: '/outils/carte-meteo-info/?cartes=france-isobares', libelle: 'France : isobares' },
      { href: '/outils/probabilite-neige/', libelle: '❄️ Probabilité de neige (France, Europe)' },
      { href: '/outils/neige-3d/', libelle: '🏔️ Neige en 3D (PO, Aude, Ariège)' },
      { href: '/outils/ombres-europe/', libelle: '🧍 Longueur des ombres (Europe, France)' },
      { href: '/outils/coefficients-maree/', libelle: '🌊 Coefficients de marée' },
      ...CARTES_PRATIQUES,
      { href: '/outils/previsions-saisonnieres/', libelle: 'Prévisions saisonnières' },
      { href: '/outils/tendance-9-mois-france/', libelle: 'Tendance à 9 mois : France' },
      { href: '/outils/carte-meteo/animations/', libelle: 'Animations GIF / MP4' },
      { href: '/outils/carte-meteo/video/?format=facebook&zone=FR', libelle: '📘 Vidéo Facebook : France' },
    ],
  },
  {
    titre: 'ALERTES',
    rouge: true,
    pages: [
      { href: '/outils/carte-meteo-info/?cartes=alertes', libelle: '⚠️ Cartes Alertes' },
    ],
  },
  {
    titre: 'Actu',
    rouge: true,
    pages: [
      { href: '/outils/actu/', libelle: '📱 Actu : affiche des températures et radar' },
      { href: '/outils/studio-reseaux-sociaux/', libelle: '💡 Studio réseaux sociaux : les idées de posts du jour' },
      { href: '/outils/studio-presse/', libelle: '🗞️ Studio Presse : les sujets du jour' },
    ],
  },
  {
    titre: 'Observations et relevés',
    pages: [
      { href: '/outils/observations-en-direct/', libelle: 'Observations en direct' },
      { href: '/outils/temperatures-en-direct/', libelle: 'Températures en direct' },
      { href: '/outils/animation-releves/', libelle: 'Animation des relevés' },
      { href: '/outils/releves-en-direct/', libelle: 'Super tableau des relevés' },
    ],
  },
  {
    titre: 'Records et climat',
    pages: [
      { href: '/outils/records-temperature/', libelle: 'Records de température' },
      { href: '/outils/nuits-tropicales/', libelle: 'Nuits tropicales' },
      { href: '/outils/calendrier-inondations/', libelle: 'Calendrier des inondations' },
      { href: '/outils/neige-france/', libelle: 'La neige en France depuis 1958' },
      { href: '/outils/neige-noel/', libelle: 'Neige à Noël depuis 1958' },
      { href: '/outils/vagues-chaleur-froid/', libelle: 'Vagues de chaleur et de froid depuis 1958' },
      { href: '/outils/gelees-et-canicules/', libelle: 'Gelées, nuits tropicales et canicules depuis 1959' },
      { href: '/outils/pluies-et-secheresses/', libelle: 'Pluies et sécheresses depuis 1959' },
      { href: '/outils/climat-2100/', libelle: 'Ma commune en 2100' },
      { href: '/outils/temperature-mondiale/', libelle: 'Température mondiale depuis 1850' },
      { href: '/outils/eau-qui-manque/', libelle: 'L’eau qui manque (restrictions d’eau)' },
      { href: '/outils/dicrim/', libelle: 'Risques majeurs : DICRIM renseigné ?' },
      { href: '/outils/graph/', libelle: 'Graph : ITN, températures, pluie' },
    ],
  },
];

/** Toutes les pages à plat : boutons en haut de page sur les écrans sans menu à gauche. */
export const PAGES_DE_TRAVAIL: PageDeTravail[] = [
  { href: '/outils/', libelle: 'Tous les outils' },
  ...GROUPES_DE_PAGES.flatMap((g) => [
    ...(g.href ? [{ href: g.href, libelle: g.titre, logo: g.logo }] : []),
    ...g.pages.filter((x) => !x.href.includes('#')).map((x) => ({ ...x, logo: x.logo ?? g.logo })),
  ]),
];

/** Liens vers toutes les pages de travail en haut de page, sur les écrans sans menu à gauche. */
export default function NavPagesDeTravail() {
  return (
    <nav aria-label="Pages de travail" className="mb-4 flex flex-wrap xl:hidden items-center gap-1.5 text-sm">
      <span className="font-semibold">Pages de travail</span>
      {PAGES_DE_TRAVAIL.map((x) => (
        <Link key={x.href} href={x.href} prefetch={false} className="rounded-md sm:whitespace-nowrap border border-border bg-surface px-3 py-1.5 hover:border-primary">
          {x.logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={x.logo} alt="" className="mr-1.5 inline-block h-5 w-5 align-[-4px] object-contain" />
          ) : null}
          {x.libelle}
        </Link>
      ))}
    </nav>
  );
}
