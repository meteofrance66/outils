/**
 * Catalogue unique des pages de travail : le menu latéral, le tiroir du téléphone, les pages de famille et la recherche le lisent tous.
 * Ajouter un outil = ajouter une ligne ici. `scripts/selftest-catalogue.ts` vérifie que chaque adresse mène à une page existante
 * et qu'aucune adresse des anciens menus ne s'est perdue.
 */

export type FamilleId =
  | 'accueil'
  | 'po'
  | 'observations'
  | 'previsions'
  | 'climatologie'
  | 'radar'
  | 'mer'
  | 'pratique'
  | 'histoire'
  | 'jeux'
  | 'studio'
  | 'calculateurs'
  | 'sites';

export type IconeId = 'accueil' | 'po' | 'obs' | 'prev' | 'clim' | 'radar' | 'mer' | 'prat' | 'hist' | 'jeux' | 'studio' | 'calc' | 'lien';

export interface Famille {
  id: FamilleId;
  titre: string;
  icone: IconeId;
  /** Couleur de la famille (pastille, liseré des cartes). */
  couleur: string;
  description: string;
  /** Section du menu : les familles de données, puis la production. */
  section: 'haut' | 'donnees' | 'production' | 'bas';
}

export interface Entree {
  href: string;
  libelle: string;
  famille: FamilleId;
  /** Intitulé du menu latéral, sur une seule ligne ; le libellé complet reste dans les pages de famille, la recherche et la bulle d'aide. */
  court?: string;
  /** Intertitre dans la famille. */
  rubrique?: string;
  /** Mots de la recherche en plus du libellé (synonymes, vents locaux, formats…). */
  mots?: string;
  /** false : seulement dans la page de la famille et la recherche, pas dans le menu latéral. */
  menu?: boolean;
  /** Lien vers un autre site (nouvel onglet). */
  externe?: boolean;
  /** Rubrique d'alerte ou de travail du jour : en rouge. */
  rouge?: boolean;
  logo?: string;
}

export const LOGO_66 = '/logos/meteo-pays-catalan-hd.png';

export const FAMILLES: Famille[] = [
  { id: 'accueil', titre: 'Accueil', icone: 'accueil', couleur: '#e00020', section: 'haut', description: 'Les sujets du jour et les accès rapides.' },
  { id: 'po', titre: 'Pyrénées-Orientales', icone: 'po', couleur: '#d4a017', section: 'haut', description: 'Cartes, tableaux, vidéos et animations du département.' },
  { id: 'observations', titre: 'Observations', icone: 'obs', couleur: '#2563eb', section: 'donnees', description: 'Relevés des stations en direct, d’aujourd’hui et d’hier, classements et extrêmes.' },
  { id: 'previsions', titre: 'Prévisions', icone: 'prev', couleur: '#7c3aed', section: 'donnees', description: 'Cartes du jour, de plusieurs jours, du week-end, neige, vent et tendances.' },
  { id: 'climatologie', titre: 'Climatologie', icone: 'clim', couleur: '#d97706', section: 'donnees', description: 'Bilans, normales et écarts, records, sécheresses et évolution du climat.' },
  { id: 'radar', titre: 'Radar et animations', icone: 'radar', couleur: '#0d9488', section: 'donnees', description: 'Pluie en direct au radar, animations et vidéos des relevés et des prévisions.' },
  { id: 'mer', titre: 'Mer et littoral', icone: 'mer', couleur: '#0891b2', section: 'donnees', description: 'Marées, vagues et température de la mer.' },
  { id: 'pratique', titre: 'Météo pratique', icone: 'prat', couleur: '#16a34a', section: 'donnees', description: 'Routes, activités dehors, maison, énergie et qualité de l’air.' },
  { id: 'histoire', titre: 'Histoire et culture', icone: 'hist', couleur: '#92400e', section: 'donnees', description: 'Épisodes du passé, tempêtes, inondations, Noëls blancs et dictons.' },
  { id: 'jeux', titre: 'Jeux et quiz', icone: 'jeux', couleur: '#db2777', section: 'donnees', description: 'Quiz météo à publier.' },
  { id: 'studio', titre: 'Studio de production', icone: 'studio', couleur: '#e00020', section: 'production', description: 'Cartes, alertes, vidéos, tableaux et publications pour les réseaux.' },
  { id: 'calculateurs', titre: 'Calculateurs', icone: 'calc', couleur: '#475569', section: 'bas', description: 'Convertisseurs et calculateurs : météo, assurance, risques, climat, BTP.' },
  { id: 'sites', titre: 'Sites Alertes-Météo', icone: 'lien', couleur: '#475569', section: 'bas', description: 'Les autres sites d’Alertes-Météo.' },
];

/** Carte du Studio Presse, ouverte sur la page des outils (le Studio y est en entier depuis le 31/12/2026). */
export const versCarteStudio = (carte: string) => `/outils/?carte=${carte}`;
const S = versCarteStudio;
const A = (carte: string) => `/outils/actu/?carte=${carte}`;
const V = (q: string) => `/outils/carte-meteo/video/?${q}`;

/** Tableaux des températures de deux journées, ouverts directement dans Actu (boutons des jours et accès rapides). */
export const TABLEAUX_JOURS: { href: string; libelle: string; court: string; studio: 'tableau-j2-j1' | 'tableau-j1-j0' | 'deux-jours' }[] = [
  { href: A('tableau-j-2-j-1'), libelle: '🌡️ T° J-2 et J-1 (avant-hier et hier)', court: 'J-2 et J-1 : avant-hier et hier', studio: 'tableau-j2-j1' },
  { href: A('tableau-j-1-j0'), libelle: '🌡️ T° J-1 et J0 (hier et aujourd’hui)', court: 'J-1 et J0 : hier et aujourd’hui', studio: 'tableau-j1-j0' },
  { href: A('tableau-j0-j1'), libelle: '🌡️ T° J0 et J+1 (aujourd’hui et le jour suivant)', court: 'J0 et J+1 : aujourd’hui et le jour suivant', studio: 'deux-jours' },
];

export const CATALOGUE: Entree[] = [
  // ─── Accueil : le travail du jour ───
  { famille: 'accueil', href: '/outils/', libelle: 'Studio Presse : alertes et sujets du jour', court: 'Alertes et sujets du jour', mots: 'accueil bonjour tableau de bord alertes vigilance sujets du jour chiffres à la une journalistes articles records' },
  { famille: 'accueil', href: '/outils/tous/', libelle: 'Tous les outils', mots: 'liste sommaire calculateurs convertisseurs' },
  { famille: 'accueil', href: '/outils/mes-modeles/', libelle: 'Mes modèles et productions', court: 'Mes modèles', mots: 'modèle journal réglages logo format historique téléchargements' },
  { famille: 'accueil', rubrique: 'Accès rapides', rouge: true, href: TABLEAUX_JOURS[0].href, libelle: TABLEAUX_JOURS[0].libelle, court: '🌡️ T° avant-hier et hier', mots: 'tableau températures avant-hier hier écart' },
  { famille: 'accueil', rubrique: 'Accès rapides', rouge: true, href: TABLEAUX_JOURS[1].href, libelle: TABLEAUX_JOURS[1].libelle, court: '🌡️ T° hier et aujourd’hui', mots: 'tableau températures hier aujourd’hui écart' },
  { famille: 'accueil', rubrique: 'Accès rapides', rouge: true, href: TABLEAUX_JOURS[2].href, libelle: TABLEAUX_JOURS[2].libelle, court: '🌡️ T° aujourd’hui, demain', mots: 'tableau températures demain écart prévision' },
  { famille: 'accueil', rubrique: 'Accès rapides', rouge: true, href: '/outils/actu/', libelle: '📱 Actu : affiches des températures et radar', court: '📱 Actu : T° et radar', mots: 'affiches visuels du moment relevés' },
  { famille: 'accueil', rubrique: 'Accès rapides', rouge: true, href: '/outils/studio-reseaux-sociaux/', libelle: '💡 Studio réseaux sociaux : les idées de posts du jour', court: '💡 Idées de posts du jour', mots: 'facebook instagram planning posts dicton' },
  { famille: 'accueil', rubrique: 'Accès rapides', rouge: true, href: '/outils/carte-meteo-info/?cartes=alertes', libelle: '⚠️ Cartes Alertes', mots: 'vigilance orange rouge' },
  { famille: 'accueil', rubrique: 'Accès rapides', rouge: true, href: '/outils/carte-meteo/carte-alerte/', libelle: '🚨 Alertes réseaux', mots: 'tiktok facebook alerte record orage vigilance' },

  // ─── Pyrénées-Orientales ───
  { famille: 'po', logo: LOGO_66, href: '/outils/pyrenees-orientales/', libelle: 'Vue d’ensemble Pyrénées-Orientales', court: 'Vue d’ensemble', mots: '66 catalogne perpignan roussillon' },
  { famille: 'po', logo: LOGO_66, href: '/outils/le-66-en-chiffres/', libelle: '🏆 Le 66 en chiffres : extrêmes et classements', court: '🏆 Le 66 en chiffres', mots: 'classement extrêmes perpignan' },
  { famille: 'po', logo: LOGO_66, href: '/outils/pyrenees-orientales/#carte', libelle: 'Carte du jour avec pictos', court: 'Carte du jour' },
  { famille: 'po', logo: LOGO_66, href: '/outils/pyrenees-orientales/#planche', libelle: 'Planche par jour et tableau', court: 'Planche et tableau' },
  { famille: 'po', logo: LOGO_66, href: '/outils/pyrenees-orientales/#infos', libelle: 'Cartes infos du département', court: 'Cartes infos' },
  { famille: 'po', logo: LOGO_66, href: '/outils/pyrenees-orientales/#animation-releves', libelle: 'Relevés animés (observations)', court: 'Relevés animés' },
  { famille: 'po', logo: LOGO_66, href: '/outils/pyrenees-orientales/#animation', libelle: 'Animations pluie, vent, températures', court: 'Animations pluie, vent', mots: 'tramontane gif mp4' },
  { famille: 'po', logo: LOGO_66, href: '/outils/pyrenees-orientales/#planche-champs', libelle: '🎨 Cartes en couleurs (image) : Pyrénées-Orientales', court: '🎨 Cartes en couleurs' },
  { famille: 'po', logo: LOGO_66, href: '/outils/carte-meteo/bilan-mois/', libelle: 'Bilan du mois : Pyrénées-Orientales', court: 'Bilan du mois', mots: 'bilan mensuel' },
  { famille: 'po', logo: LOGO_66, rubrique: 'Vidéos', href: '/outils/carte-meteo/video/', libelle: '🎬 Vidéo TikTok du week-end', court: '🎬 TikTok du week-end', mots: 'tiktok week-end short' },
  { famille: 'po', logo: LOGO_66, rubrique: 'Vidéos', href: V('format=facebook&zone=66'), libelle: '📘 Vidéo Facebook : Pyrénées-Orientales', court: '📘 Vidéo Facebook' },
  { famille: 'po', logo: LOGO_66, rubrique: 'Vidéos', href: V('zone=66&special=montagne'), libelle: '🏔️ Vidéo spéciale montagne : Pyrénées-Orientales', court: '🏔️ Vidéo montagne', mots: 'ski canigou cerdagne' },
  { famille: 'po', logo: LOGO_66, rubrique: 'Vidéos', href: V('zone=66&special=ete'), libelle: '🏖️ Vidéo spéciale été : Pyrénées-Orientales', court: '🏖️ Vidéo été', mots: 'plage été' },
  { famille: 'po', logo: LOGO_66, rubrique: 'Vidéos', href: V('zone=66&abonne=1'), libelle: '🔔 Vidéo TikTok + Abonnez-vous : Pyrénées-Orientales', court: '🔔 TikTok s’abonner' },
  { famille: 'po', logo: LOGO_66, rubrique: 'Vidéos', href: V('zone=66&type=alerte'), libelle: '⚠️ Vidéo TikTok alertes orange : Pyrénées-Orientales', court: '⚠️ TikTok alertes', mots: 'vigilance' },
  { famille: 'po', logo: LOGO_66, rubrique: 'Vidéos', href: V('zone=66&type=tendance'), libelle: '📈 Vidéo TikTok tendance : Pyrénées-Orientales', court: '📈 TikTok tendance' },
  { famille: 'po', logo: LOGO_66, rubrique: 'Vidéos', href: V('zone=66&type=cartes'), libelle: '🎨 Vidéo TikTok cartes en couleurs : Pyrénées-Orientales', court: '🎨 TikTok en couleurs' },

  // ─── Observations ───
  { famille: 'observations', rubrique: 'En direct', href: '/outils/observations-en-direct/', libelle: 'Observations en direct', mots: 'pluie rafales pression humidex ressenti radar direct' },
  { famille: 'observations', rubrique: 'En direct', href: '/outils/temperatures-en-direct/', libelle: 'Températures en direct', mots: 'records battus direct' },
  { famille: 'observations', rubrique: 'En direct', href: '/outils/releves-en-direct/', libelle: 'Super tableau des relevés', mots: 'tableau stations météo-france' },
  { famille: 'observations', rubrique: 'En direct', href: '/outils/animation-releves/', libelle: 'Animation des relevés', mots: 'heure par heure gif mp4 températures rafales vent tempête pluie animée couleurs' },
  { famille: 'observations', rubrique: 'En direct', href: S('rafales-heures'), libelle: '🎬 Rafales heure par heure : l’affiche animée', court: '🎬 Rafales heure par heure', mots: 'vent tempête animation animée couleurs vidéo gif mp4 tramontane mistral' },
  { famille: 'observations', rubrique: 'En direct', href: '/outils/animation-releves/?parametre=raf', libelle: '💨 Animation des rafales station par station', court: '💨 Rafales station par station', mots: 'vent rafales animé tramontane mistral tempête gif mp4', menu: false },
  { famille: 'observations', rubrique: 'En direct', href: '/outils/animation-releves/?parametre=rr', libelle: '🌧️ Animation de la pluie heure par heure', mots: 'pluie précipitations animée gif mp4', menu: false },
  { famille: 'observations', rubrique: 'Aujourd’hui', href: S('direct'), libelle: 'Températures en direct (affiche)', menu: false },
  { famille: 'observations', rubrique: 'Aujourd’hui', href: S('maxi'), libelle: 'Maxi du jour', mots: 'température maximale', menu: false },
  { famille: 'observations', rubrique: 'Aujourd’hui', href: S('mini'), libelle: 'Mini du jour', mots: 'température minimale', menu: false },
  { famille: 'observations', rubrique: 'Aujourd’hui', href: S('pluie-jour'), libelle: 'Pluie depuis minuit', mots: 'précipitations cumul', menu: false },
  { famille: 'observations', rubrique: 'Aujourd’hui', href: S('rafales-jour'), libelle: 'Rafales depuis minuit', mots: 'vent tramontane mistral autan', menu: false },
  { famille: 'observations', rubrique: 'Aujourd’hui', href: S('variation'), libelle: 'Variation en 24, 48 ou 72 heures', mots: 'hausse baisse températures', menu: false },
  { famille: 'observations', rubrique: 'Hier', href: S('tx'), libelle: 'Maxi d’hier', mots: 'température maximale', menu: false },
  { famille: 'observations', rubrique: 'Hier', href: S('tn'), libelle: 'Mini d’hier', mots: 'température minimale', menu: false },
  { famille: 'observations', rubrique: 'Hier', href: S('pluie'), libelle: 'Pluie d’hier', mots: 'précipitations cumul', menu: false },
  { famille: 'observations', rubrique: 'Hier', href: S('rafales'), libelle: 'Rafales d’hier', mots: 'vent tramontane mistral autan', menu: false },
  { famille: 'observations', rubrique: 'Hier', href: S('soleil'), libelle: 'Soleil d’hier', mots: 'ensoleillement heures de soleil', menu: false },
  { famille: 'observations', rubrique: 'Hier', href: S('amplitude'), libelle: '🌡️ Amplitude thermique d’hier', court: '🌡️ Amplitude d’hier' },
  { famille: 'observations', rubrique: 'Hier', href: S('contraste'), libelle: '↕️ Contrastes de température d’hier', court: '↕️ Contrastes d’hier' },
  { famille: 'observations', rubrique: 'Pluie et gel', href: S('pluie-totale'), libelle: 'Pluie totale en 30 jours', mots: 'cumul précipitations', menu: false },
  { famille: 'observations', rubrique: 'Pluie et gel', href: S('pluie-365'), libelle: '🌧️ Pluie totale en 365 jours', mots: 'cumul précipitations année' },
  { famille: 'observations', rubrique: 'Pluie et gel', href: S('sans-pluie'), libelle: 'Depuis combien de jours il n’a pas plu', mots: 'sécheresse', menu: false },
  { famille: 'observations', rubrique: 'Pluie et gel', href: S('sans-gel'), libelle: 'Depuis quand il n’a pas gelé', mots: 'gelée', menu: false },
  { famille: 'observations', rubrique: 'Pluie et gel', href: S('premieres-gelees'), libelle: 'Première gelée de l’hiver', mots: 'gel gelées', menu: false },
  { famille: 'observations', rubrique: 'Pluie et gel', href: S('derniere-neige'), libelle: 'La dernière neige au sol', mots: 'neige observée', menu: false },
  { famille: 'observations', rubrique: 'Classements', href: '/classements/', libelle: 'Classements', mots: 'palmarès stations' },
  { famille: 'observations', rubrique: 'Classements', href: S('palmares'), libelle: 'Palmarès : les températures les plus élevées du mois', menu: false },
  { famille: 'observations', rubrique: 'Classements', href: S('palmares-froid'), libelle: 'Palmarès : les températures les plus basses du mois', menu: false },
  { famille: 'observations', rubrique: 'Classements', href: '/outils/records-temperature/', libelle: 'Records de température', mots: 'records chaleur froid nuits tropicales extrêmes' },
  { famille: 'observations', rubrique: 'Classements', href: '/outils/carte-meteo-info/?cartes=bilan', libelle: 'Bilans des stations (cartes)', mots: 'extrêmes' },

  // ─── Prévisions ───
  { famille: 'previsions', rubrique: 'Cartes', href: '/outils/carte-meteo/carte-au-choix/', libelle: '🔎 Une carte au choix', mots: 'maxi mini pluie rafales neige orages thème' },
  { famille: 'previsions', rubrique: 'Cartes', href: '/outils/carte-meteo/', libelle: 'Carte météo (pictos)', mots: 'carte du jour prévisions journalières' },
  { famille: 'previsions', rubrique: 'Cartes', href: S('tempete-europe'), libelle: '🌀 Pluie, neige, isobares et vent sur 48 h (animation)', court: '🌀 Pluie, neige, vent 48 h', mots: 'tempête dépression précipitations neige verglas isobares vent europe cep' },
  { famille: 'previsions', rubrique: 'Cartes', href: S('tour-meteo'), libelle: '🗺️ Tour météo : le temps ville par ville (vidéo)', court: '🗺️ Tour météo (vidéo)', mots: 'tour de france régions villes capitales parcours prévision du jour demain maxi mini vidéo tiktok' },
  { famille: 'previsions', rubrique: 'Cartes', href: S('indicateur-thermique'), libelle: '🌡️ Indicateur thermique national sur 10 jours', court: '🌡️ Indicateur thermique', mots: 'température moyenne france normale coup de froid redoux tendance itn' },
  { famille: 'previsions', rubrique: 'Cartes', href: '/outils/carte-meteo/16-jours/', libelle: 'Cartes à 16 jours', mots: 'cep gfs plusieurs jours' },
  { famille: 'previsions', rubrique: 'Cartes', href: '/outils/carte-meteo/tendances/', libelle: 'Planches tendances', mots: 'plusieurs jours' },
  { famille: 'previsions', rubrique: 'Cartes', href: '/outils/carte-meteo/tendances-par-theme/', libelle: '🗺️ Tendances par thème' },
  { famille: 'previsions', rubrique: 'Cartes', href: '/outils/carte-meteo-info/', libelle: 'Cartes infos' },
  { famille: 'previsions', rubrique: 'Cartes', href: A('semaine'), libelle: 'Météo à plusieurs jours (affiche)', menu: false },
  { famille: 'previsions', rubrique: 'Cartes', href: '/outils/carte-meteo-info/?cartes=europe', libelle: 'Europe : isobares', mots: 'pression dépression anticyclone' },
  { famille: 'previsions', rubrique: 'Cartes', href: '/outils/carte-meteo-info/?cartes=france-isobares', libelle: 'France : isobares', mots: 'pression dépression anticyclone' },
  { famille: 'previsions', rubrique: 'Week-end', href: S('soleil-week-end'), libelle: 'Soleil du week-end', mots: 'samedi dimanche', menu: false },
  { famille: 'previsions', rubrique: 'Week-end', href: S('ciel-gris'), libelle: 'Carte météo : gris ou soleil ?', mots: 'anticyclone nuages', menu: false },
  { famille: 'previsions', rubrique: 'Week-end', href: S('gris-anticyclone'), libelle: 'Pourquoi fait-il gris sous un anticyclone ?', menu: false },
  { famille: 'previsions', rubrique: 'Neige et froid', href: '/outils/probabilite-neige/', libelle: '❄️ Probabilité de neige (France, Europe)', court: '❄️ Probabilité de neige' },
  { famille: 'previsions', rubrique: 'Neige et froid', href: S('froid-nuits'), libelle: '🥶 Le froid qui arrive : les 7 prochaines nuits', court: '🥶 Le froid qui arrive', mots: 'froid gel gelées minimales tn nuits semaine communes carte normale vague de froid' },
  { famille: 'previsions', rubrique: 'Neige et froid', href: S('neige-semaine'), libelle: '❄️ Probabilité qu’il neige cette semaine', court: '❄️ Neige cette semaine ?' },
  { famille: 'previsions', rubrique: 'Neige et froid', href: S('bulletin-neige'), libelle: '🌨️ Bulletin « Neige possible »', court: '🌨️ Bulletin neige', mots: 'flux d’air dépression' },
  { famille: 'previsions', rubrique: 'Neige et froid', href: S('pluie-neige'), libelle: 'Limite pluie-neige', menu: false },
  { famille: 'previsions', rubrique: 'Neige et froid', href: S('altitude-zero'), libelle: '🏔️ À quelle altitude gèle-t-il ?', court: '🏔️ Altitude du gel', mots: 'isotherme zéro' },
  { famille: 'previsions', rubrique: 'Neige et froid', href: '/outils/neige-3d/', libelle: '🏔️ Neige en 3D (Pyrénées)', court: '🏔️ Neige en 3D' },
  { famille: 'previsions', rubrique: 'Vent et orages', href: S('risque-tempete'), libelle: 'Risque de tempête sur 3, 5, 7 et 10 jours', court: 'Risque de tempête', mots: 'rafales vent tramontane mistral' },
  { famille: 'previsions', rubrique: 'Vent et orages', href: A('rafales-video'), libelle: 'Rafales prévues (vidéo et carte)', mots: 'vent tramontane mistral', menu: false },
  { famille: 'previsions', rubrique: 'Vent et orages', href: A('orages'), libelle: 'Précipitations et orages (vidéo et carte)', mots: 'orage foudre', menu: false },
  { famille: 'previsions', rubrique: 'Vent et orages', href: A('precipitations'), libelle: 'Total des précipitations prévues', mots: 'pluie cumul', menu: false },
  { famille: 'previsions', rubrique: 'Long terme', href: '/outils/previsions-saisonnieres/', libelle: 'Prévisions saisonnières' },
  { famille: 'previsions', rubrique: 'Long terme', href: '/outils/tendance-9-mois-france/', libelle: 'Tendance à 9 mois : France' },
  { famille: 'previsions', rubrique: 'Long terme', href: S('nao-zonal'), libelle: '🌀 Indice NAO et flux d’ouest (15 jours)', court: '🌀 NAO et flux d’ouest', mots: 'nao oscillation nord atlantique flux zonal ouest blocage régime de temps tendance gefs' },
  { famille: 'previsions', rubrique: 'Long terme', href: S('regimes-temps'), libelle: '🧭 Régimes de temps sur l’Europe (15 jours)', court: '🧭 Régimes de temps', mots: 'régimes de temps ecmwf blocage scandinave groenlandais dorsale atlantique zonal creux tendance ensemble 15 jours' },
  { famille: 'previsions', rubrique: 'Long terme', href: S('el-nino'), libelle: '🌊 El Niño dans le Pacifique', court: '🌊 El Niño (Pacifique)', mots: 'la niña enso' },

  // ─── Climatologie ───
  { famille: 'climatologie', rubrique: 'Bilans', href: '/outils/carte-meteo/bilan-france/', libelle: 'Bilan du mois : France (planche)', court: 'Bilan du mois (planche)', mots: 'bilan mensuel' },
  { famille: 'climatologie', rubrique: 'Bilans', href: '/outils/carte-meteo-info/?cartes=bilan-mois', libelle: 'Bilan du mois : France (cartes)', court: 'Bilan du mois (cartes)', mots: 'bilan mensuel' },
  { famille: 'climatologie', rubrique: 'Bilans', href: S('bilan-annee'), libelle: 'Le bilan de l’année', mots: 'bilan annuel' },
  { famille: 'climatologie', rubrique: 'Bilans', href: S('annee-departements'), libelle: '🗺️ Maxi et mini de l’année par département', court: '🗺️ Maxi et mini de l’année', mots: 'bilan annuel température la plus haute la plus basse de l’année département carte chaleur froid canicule vague de froid 2026' },
  { famille: 'climatologie', rubrique: 'Bilans', href: S('mois-annee'), libelle: 'L’année mois par mois', menu: false },
  { famille: 'climatologie', rubrique: 'Bilans', href: S('bilan-passe'), libelle: 'Bilan d’un mois ou d’une année depuis 1959', menu: false },
  { famille: 'climatologie', rubrique: 'Bilans', href: S('bilan-departement'), libelle: 'Bilan d’un département depuis 1959', menu: false },
  { famille: 'climatologie', rubrique: 'Bilans', href: S('jour-passe'), libelle: 'Carte d’un jour passé', menu: false },
  { famille: 'climatologie', rubrique: 'Normales et écarts', href: S('ecart'), libelle: 'Écart à la normale, hier', mots: 'anomalie' },
  { famille: 'climatologie', rubrique: 'Normales et écarts', href: S('ecart-mois'), libelle: 'Écart à la normale du mois', mots: 'anomalie' },
  { famille: 'climatologie', rubrique: 'Normales et écarts', href: S('pluie-normale'), libelle: 'Pluie par rapport à la normale', menu: false },
  { famille: 'climatologie', rubrique: 'Normales et écarts', href: S('jours-gel'), libelle: 'Jours de gel et normale', menu: false },
  { famille: 'climatologie', rubrique: 'Normales et écarts', href: S('jours-chaud'), libelle: 'Jours de chaleur (30°C ou plus) et normale', mots: 'canicule', menu: false },
  { famille: 'climatologie', rubrique: 'Normales et écarts', href: S('fiche-climat'), libelle: 'Fiche climat d’une ville', mots: 'normales climatiques', menu: false },
  { famille: 'climatologie', rubrique: 'Records', href: S('records-departements'), libelle: '🗺️ Records absolus par département : froid et chaleur', court: '🗺️ Records absolus', mots: 'record absolu département carte froid chaleur température la plus basse la plus haute mouthe vérargues' },
  { famille: 'climatologie', rubrique: 'Records', href: S('record-maxi-jour'), libelle: 'Maxi record du jour', mots: 'records journaliers', menu: false },
  { famille: 'climatologie', rubrique: 'Records', href: S('record-mini-jour'), libelle: 'Mini record du jour', mots: 'records journaliers', menu: false },
  { famille: 'climatologie', rubrique: 'Records', href: A('record-maxi-mois'), libelle: 'Maxi record du mois', mots: 'records mensuels', menu: false },
  { famille: 'climatologie', rubrique: 'Records', href: A('record-mini-mois'), libelle: 'Mini record du mois', mots: 'records mensuels', menu: false },
  { famille: 'climatologie', rubrique: 'Records', href: S('jamais-temperature'), libelle: 'Température du mois : du jamais vu depuis…', mots: 'record', menu: false },
  { famille: 'climatologie', rubrique: 'Records', href: S('jamais-pluie'), libelle: 'Pluie du mois : du jamais vu depuis…', mots: 'record', menu: false },
  { famille: 'climatologie', rubrique: 'Records', href: S('jamais-temperature-annee'), libelle: 'Température de l’année : du jamais vu depuis…', mots: 'record', menu: false },
  { famille: 'climatologie', rubrique: 'Records', href: S('jamais-pluie-annee'), libelle: 'Pluie de l’année : du jamais vu depuis…', mots: 'record', menu: false },
  { famille: 'climatologie', rubrique: 'Sécheresse et eau', href: '/outils/pluies-et-secheresses/', libelle: 'Pluies et sécheresses depuis 1959', court: 'Pluies et sécheresses' },
  { famille: 'climatologie', rubrique: 'Sécheresse et eau', href: '/outils/eau-qui-manque/', libelle: 'L’eau qui manque (restrictions d’eau)', court: 'L’eau qui manque', mots: 'sécheresse arrêtés' },
  { famille: 'climatologie', rubrique: 'Sécheresse et eau', href: S('sols'), libelle: 'Sécheresse des sols', menu: false },
  { famille: 'climatologie', rubrique: 'Sécheresse et eau', href: S('sols-normale'), libelle: '🌱 Sols plus secs que la normale : la part du territoire', court: '🌱 Sols plus secs que la normale', mots: 'sécheresse des sols humidité SWI pourcentage part du territoire classes bulletin situation hydrologique exceptionnellement inhabituellement sec humide' },
  { famille: 'climatologie', rubrique: 'Sécheresse et eau', href: S('nappes'), libelle: 'Niveau des nappes', mots: 'eaux souterraines', menu: false },
  { famille: 'climatologie', rubrique: 'Sécheresse et eau', href: S('eau'), libelle: 'Pluie moins évaporation', menu: false },
  { famille: 'climatologie', rubrique: 'Sécheresse et eau', href: S('pluie-manque'), libelle: 'Manque de pluie : la courbe d’une ville', menu: false },
  { famille: 'climatologie', rubrique: 'Sécheresse et eau', href: S('croise-temps'), libelle: 'Température et pluie croisées', menu: false },
  { famille: 'climatologie', rubrique: 'Sécheresse et eau', href: S('croise-sols'), libelle: 'Sols et pluie à venir', menu: false },
  { famille: 'climatologie', rubrique: 'Évolution du climat', href: '/outils/climat-2100/', libelle: 'Ma commune en 2100', mots: 'réchauffement drias' },
  { famille: 'climatologie', rubrique: 'Évolution du climat', href: '/outils/graph/', libelle: 'Graph : ITN, températures, pluie', court: 'Graph : ITN, T°, pluie', mots: 'graphique indicateur thermique national' },
  { famille: 'climatologie', rubrique: 'Évolution du climat', href: '/outils/graph/?graphique=annees-chaudes', libelle: '🔥 Les 10 années les plus chaudes', menu: false },
  { famille: 'climatologie', rubrique: 'Évolution du climat', href: '/outils/graph/?graphique=annees-chaudes&forme=rayures', libelle: '🌈 Les années en rayures', mots: 'warming stripes', menu: false },
  { famille: 'climatologie', rubrique: 'Évolution du climat', href: S('jours-sans-degel'), libelle: '🧊 Jours sans dégel et jours de gel : 1961-1990 contre 1996-2025', court: '🧊 Jours de gel : évolution' },
  { famille: 'climatologie', rubrique: 'Évolution du climat', href: S('gelees-evolution'), libelle: '🍂 Premières et dernières gelées : 1961-1990 contre 1996-2025', court: '🍂 Gelées : évolution' },
  { famille: 'climatologie', rubrique: 'Évolution du climat', href: S('pluies-extremes'), libelle: '⛈️ Pluies extrêmes : 1961-1990 contre 1996-2025', court: '⛈️ Pluies extrêmes' },
  { famille: 'climatologie', rubrique: 'Évolution du climat', href: S('evolution-saisons'), libelle: 'Évolution du climat par saison', menu: false },
  { famille: 'climatologie', rubrique: 'Évolution du climat', href: S('duree-saisons'), libelle: 'La durée des étés et des hivers', menu: false },
  { famille: 'climatologie', rubrique: 'Gel, chaleur et neige', href: '/outils/gelees-et-canicules/', libelle: 'Gelées, nuits tropicales et canicules depuis 1959', court: 'Gelées et canicules' },
  { famille: 'climatologie', rubrique: 'Gel, chaleur et neige', href: '/outils/nuits-tropicales/', libelle: 'Nuits tropicales' },
  { famille: 'climatologie', rubrique: 'Gel, chaleur et neige', href: S('nuits-ville'), libelle: 'Nuits tropicales d’une ville', menu: false },
  { famille: 'climatologie', rubrique: 'Gel, chaleur et neige', href: '/outils/neige-france/', libelle: 'La neige en France depuis 1958', court: 'La neige depuis 1958', mots: 'enneigement historique' },
  { famille: 'climatologie', rubrique: 'Gel, chaleur et neige', href: S('premier-40'), libelle: 'Le premier 40°C', mots: 'canicule record', menu: false },
  { famille: 'climatologie', rubrique: 'Une ville, une station', href: S('histoire-station'), libelle: 'Histoire d’une station météo', menu: false },
  { famille: 'climatologie', rubrique: 'Une ville, une station', href: S('bulles-annees'), libelle: 'Une bulle par année : température et pluie', menu: false },
  { famille: 'climatologie', rubrique: 'Monde', href: '/outils/temperature-mondiale/', libelle: 'Température mondiale depuis 1850', court: 'Température mondiale', mots: 'réchauffement global' },

  // ─── Radar et animations ───
  { famille: 'radar', rubrique: 'Radar', href: A('radar'), libelle: '📡 Radar de la pluie en direct', court: '📡 Radar en direct', mots: 'précipitations image mp4 gif extrapolation' },
  { famille: 'radar', rubrique: 'Radar', href: A('pluies-tombees'), libelle: '☔ Pluies tombées (hier…)', mots: 'cumuls observés' },
  { famille: 'radar', rubrique: 'Radar', href: A('neige-tombee'), libelle: '❄️ Neige tombée (hier…)', mots: 'neige observée' },
  { famille: 'radar', rubrique: 'Animations', href: '/outils/carte-meteo/animations/', libelle: 'Animations GIF / MP4', mots: 'pluie vent 1 à 5 jours' },
  { famille: 'radar', rubrique: 'Animations', href: A('neige'), libelle: 'Chutes de neige (vidéo et carte)', menu: false },
  { famille: 'radar', rubrique: 'Animations', href: A('pluie-neige'), libelle: 'Pluie / neige (vidéo et carte)', menu: false },

  // ─── Mer et littoral ───
  { famille: 'mer', href: '/outils/coefficients-maree/', libelle: '🌊 Coefficients de marée', mots: 'marées horaires pleine mer grandes marées shom' },
  { famille: 'mer', href: S('temperature-mer'), libelle: '🌊 Température de la mer', mots: 'baignade eau' },
  { famille: 'mer', href: S('vagues-france'), libelle: '🌊 Vagues autour de la France, animation sur 48 h', court: '🌊 Vagues en France (48 h)', mots: 'houle tempête submersion manche atlantique méditerranée' },
  { famille: 'mer', href: S('vent-littoral'), libelle: '💨 Vent sur le littoral : rafales, force et vagues sur 3 jours', court: '💨 Vent sur le littoral', mots: 'bulletin marine côte rafales beaufort coup de vent manche atlantique méditerranée corse' },
  { famille: 'mer', href: S('vagues'), libelle: '🏄 Hauteur des vagues, de Cerbère à Sète', court: '🏄 Vagues, Cerbère à Sète', mots: 'houle surf' },

  // ─── Météo pratique ───
  { famille: 'pratique', rubrique: 'Routes', href: S('meteo-routes'), libelle: '🚗 Météo des routes (verglas, brouillard, vent…)', court: '🚗 Météo des routes', mots: 'état des routes conditions circulation' },
  { famille: 'pratique', rubrique: 'Routes', href: S('vacances-routes'), libelle: '🧳 Départs et retours de vacances : la météo des routes', court: '🧳 Routes des vacances' },
  { famille: 'pratique', rubrique: 'Routes', href: S('verglas'), libelle: 'Verglas : les heures à risque', mots: 'gel route', menu: false },
  { famille: 'pratique', rubrique: 'Routes', href: S('loi-montagne'), libelle: '⛓️ Pneus hiver ou chaînes obligatoires : les communes (loi montagne)', court: '⛓️ Pneus hiver ou chaînes', mots: 'loi montagne équipements hivernaux pneus neige chaussettes 3PMSF obligation 1er novembre 31 mars communes zone carte' },
  { famille: 'pratique', rubrique: 'Routes', href: S('brouillard'), libelle: '🌫️ Brouillard : où verra-t-on mal ?', court: '🌫️ Brouillard', mots: 'visibilité' },
  { famille: 'pratique', rubrique: 'Routes', href: S('aquaplanage'), libelle: 'Aquaplanage : où lever le pied ?', mots: 'pluie route', menu: false },
  { famille: 'pratique', rubrique: 'Routes', href: S('vent-routes'), libelle: 'Vent de travers sur les autoroutes', mots: 'rafales camions', menu: false },
  { famille: 'pratique', rubrique: 'Routes', href: S('gelee-blanche'), libelle: 'Gelée blanche : faut-il gratter ?', court: 'Gelée blanche', mots: 'pare-brise givré givre voiture' },
  { famille: 'pratique', rubrique: 'Dehors', href: S('activites'), libelle: '🥾 Activités dehors (randonnée, vélo, linge…)', court: '🥾 Activités dehors', mots: 'loisirs terrasse plein air' },
  { famille: 'pratique', rubrique: 'Dehors', href: S('abri-vent'), libelle: '💨 Où s’abriter du vent ?', mots: 'tramontane mistral' },
  { famille: 'pratique', rubrique: 'Dehors', href: S('neige-stations'), libelle: '⛷️ Neige dans les stations de ski', court: '⛷️ Stations de ski', mots: 'montagne enneigement ski' },
  { famille: 'pratique', rubrique: 'Dehors', href: S('soleil-lever'), libelle: '🌅 Lever et coucher du soleil : le jour gagné depuis le solstice', court: '🌅 Lever, coucher du soleil', mots: 'soleil lever coucher aube crépuscule durée du jour jours rallongent raccourcissent solstice heure' },
  { famille: 'pratique', rubrique: 'Dehors', href: S('soleil-carte'), libelle: '🗺️ Le soleil sur la carte : lever le plus tardif, jour le plus court, changement d’heure', court: '🗺️ Le soleil sur la carte', mots: 'soleil lever coucher tardif solstice jour le plus court heure d’hiver heure d’été changement d’heure carte départements' },
  { famille: 'pratique', rubrique: 'Dehors', href: S('pleine-lune'), libelle: '🌕 Pleine Lune : l’heure de son lever et le ciel prévu', court: '🌕 Pleine Lune', mots: 'lune astronomie super lune lever nuit ciel éclipse photo' },
  { famille: 'pratique', rubrique: 'Dehors', href: '/outils/ombres-europe/', libelle: '🧍 Longueur des ombres (Europe, France)', court: '🧍 Longueur des ombres', mots: 'soleil hauteur' },
  { famille: 'pratique', rubrique: 'Dehors', href: A('air'), libelle: '🍃 Qualité de l’air', mots: 'pollution ozone particules atmo' },
  { famille: 'pratique', rubrique: 'Maison et énergie', href: S('confort-nuit'), libelle: '😴 Dormir fenêtre ouverte ? Le confort de la nuit', court: '😴 Nuit fenêtre ouverte ?' },
  { famille: 'pratique', rubrique: 'Maison et énergie', href: S('surchauffe'), libelle: '🥵 Surchauffe des logements', court: '🥵 Chaleur des logements', mots: 'canicule chaleur' },
  { famille: 'pratique', rubrique: 'Maison et énergie', href: S('fissures'), libelle: '🏚️ Fissures des maisons (sols argileux)', court: '🏚️ Fissures des maisons', mots: 'retrait gonflement argiles sécheresse' },
  { famille: 'pratique', rubrique: 'Population', href: S('population-2070'), libelle: '🏘️ Population en 2030, 2050 ou 2070 par département (Insee)', court: '🏘️ Population à venir', mots: 'démographie habitants projections insee omphale départements qui se vident' },
  { famille: 'pratique', rubrique: 'Maison et énergie', href: S('chauffage'), libelle: 'Chauffage et climatisation d’une ville', mots: 'degrés-jours', menu: false },
  { famille: 'pratique', rubrique: 'Maison et énergie', href: S('production-solaire'), libelle: '☀️ Production solaire prévue', court: '☀️ Production solaire', mots: 'photovoltaïque panneaux' },
  { famille: 'pratique', rubrique: 'Maison et énergie', href: S('production-eolienne'), libelle: '⚡ Production éolienne prévue', court: '⚡ Production éolienne', mots: 'éoliennes' },
  { famille: 'pratique', rubrique: 'Maison et énergie', href: S('solaire-france'), libelle: 'Énergie solaire en France et records', menu: false },
  { famille: 'pratique', rubrique: 'Maison et énergie', href: S('energie-solaire'), libelle: 'Énergie solaire reçue dans une ville', menu: false },
  { famille: 'pratique', rubrique: 'Agriculture', href: S('froid'), libelle: 'Heures de froid des vergers', mots: 'arboriculture jardinage', menu: false },
  { famille: 'pratique', rubrique: 'Risques', href: '/outils/dicrim/', libelle: 'Risques majeurs : DICRIM renseigné ?', court: 'DICRIM des communes', mots: 'gaspar commune' },

  // ─── Histoire et culture ───
  { famille: 'histoire', href: S('passe-prevision'), libelle: '⏳ Le passé face à la prévision : est-ce possible ces prochains jours ?', court: '⏳ Passé et prévision', mots: 'épisode célèbre 1985 1956 2003 froid neige canicule comparaison prévision possible' },
  { famille: 'histoire', href: S('retro'), libelle: '🕰️ Rétrospective : un épisode du passé', court: '🕰️ Rétrospective', mots: 'ce jour dans l’histoire canicule froid pluie neige événements marquants' },
  { famille: 'histoire', href: S('tempetes'), libelle: 'Les tempêtes depuis 1950', mots: 'grandes tempêtes' },
  { famille: 'histoire', href: S('vigilances-rouges'), libelle: '🔴 Vigilances rouges par département depuis 2001', court: '🔴 Vigilances rouges', mots: 'vigilance rouge météo-france département historique nombre épisodes pluie-inondation vent canicule neige avalanches orages gard hérault' },
  { famille: 'histoire', href: '/outils/vagues-chaleur-froid/', libelle: 'Vagues de chaleur et de froid depuis 1958', court: 'Vagues chaudes et froides', mots: 'canicules historiques' },
  { famille: 'histoire', href: '/outils/calendrier-inondations/', libelle: 'Calendrier des inondations', mots: 'crues' },
  { famille: 'histoire', href: '/outils/neige-noel/', libelle: 'Neige à Noël depuis 1958', mots: 'noël blanc' },
  { famille: 'histoire', href: S('noel-blanc'), libelle: 'Le dernier Noël blanc', menu: false },
  { famille: 'histoire', href: S('nouvel-an'), libelle: '🎆 Le Nouvel An le plus perturbé depuis 1950', court: '🎆 Nouvel An perturbé', mots: 'réveillon 31 décembre' },
  { famille: 'histoire', href: S('reveillon'), libelle: 'Quel temps pour le réveillon ?', menu: false },

  // ─── Jeux et quiz ───
  { famille: 'jeux', href: S('quiz'), libelle: '🧩 Quiz météo : questions puis réponses', court: '🧩 Quiz météo', mots: 'jeu devinette' },
  { famille: 'jeux', href: S('vrai-faux'), libelle: '❓ Vrai ou faux ? Le climat en une affirmation', court: '❓ Vrai ou faux ?', mots: 'jeu devinette quiz record année mois plus chaud froid pluvieux réseaux vidéo' },
  { famille: 'jeux', href: S('duel-villes'), libelle: '🥊 Duel de deux villes : qui aura le meilleur temps ?', court: '🥊 Duel de deux villes', mots: 'duel match comparer deux villes versus vs jeu meilleur temps soleil pluie prévisions' },

  // ─── Studio de production ───
  { famille: 'studio', rubrique: 'Cartes et tableaux', href: '/outils/tab-val/', libelle: '📋 Tab Val : tableau à partir d’une liste de valeurs', court: '📋 Tab Val : tableau', mots: 'infographie tableau' },
  { famille: 'studio', rubrique: 'Vidéos', href: '/outils/carte-meteo/studio-video/', libelle: '🎞️ Studio vidéo (montage)', mots: 'bandeau transitions voix off youtube' },
  { famille: 'studio', rubrique: 'Vidéos', href: V('format=facebook&zone=FR'), libelle: '📘 Vidéo Facebook : France' },

  // ─── Calculateurs (les outils eux-mêmes viennent du registre, dans la recherche) ───
  { famille: 'calculateurs', href: '/meteo/', libelle: '🌦️ Météo', mots: 'convertisseurs pluie vent température humidité' },
  { famille: 'calculateurs', href: '/assurance/', libelle: '🛡️ Assurance', mots: 'grêle tempête indemnisation franchise' },
  { famille: 'calculateurs', href: '/risques/', libelle: '⚠️ Risques naturels', mots: 'inondation submersion' },
  { famille: 'calculateurs', href: '/climat/', libelle: '🌍 Climat', mots: 'empreinte carbone co2' },
  { famille: 'calculateurs', href: '/btp/', libelle: '🏗️ BTP', mots: 'chantier intempéries météo btp' },
];

/** Sites liés d'Alertes-Météo (ex-menu « Liens » de l'en-tête). */
export const SITES: Entree[] = [
  { href: 'https://vigilance-meteo.alertes-meteo.com/', libelle: '🚨 Vigilance météo' },
  { href: 'https://air-vigilance.alertes-meteo.com/', libelle: '🌫️ Air et vigilance pollution', mots: 'qualité de l’air' },
  { href: 'https://carte-pollen.alertes-meteo.com/', libelle: '🌼 Carte des pollens', mots: 'allergies' },
  { href: 'https://carte-crues.alertes-meteo.com/', libelle: '🌊 Carte des crues', mots: 'inondations vigicrues' },
  { href: 'https://secheresse.alertes-meteo.com/', libelle: '🏜️ Sécheresse' },
  { href: 'https://feux-de-foret.alertes-meteo.com/', libelle: '🔥 Feux de forêt', mots: 'incendies' },
  { href: 'https://evenements-majeurs.alertes-meteo.com/', libelle: '⚡ Événements majeurs' },
  { href: 'https://changement-climatique.alertes-meteo.com/', libelle: '🌍 Changement climatique' },
  { href: 'https://outre-mers.alertes-meteo.com/', libelle: '🌴 Outre-mer', mots: 'cyclones antilles réunion' },
  { href: 'https://alertes-meteo.systeme.io/meteodujour', libelle: '✉️ Météo du jour par mail', mots: 'newsletter' },
  { href: 'https://dicton-du-jour.alertes-meteo.com/', libelle: '📜 Dicton du jour', mots: 'dictons proverbes' },
].map((e) => ({ ...e, famille: 'sites' as const, externe: true }));

export const familleDe = (id: FamilleId) => FAMILLES.find((f) => f.id === id)!;

/** Toutes les entrées (catalogue et sites liés). */
export const TOUTES_ENTREES: Entree[] = [...CATALOGUE, ...SITES];

/** Pages autonomes et ce qu'elles exportent : une image seule, ou une image et une vidéo (MP4 ou GIF). Relevé dans leur code. */
const SORTIES_PAGES: Record<string, 'photo' | 'video'> = {
  '/outils/animation-releves/': 'video', '/outils/calendrier-inondations/': 'photo', '/outils/carte-meteo-info/': 'video', '/outils/carte-meteo/': 'photo',
  '/outils/carte-meteo/16-jours/': 'photo', '/outils/carte-meteo/animations/': 'video', '/outils/carte-meteo/bilan-france/': 'photo', '/outils/carte-meteo/bilan-mois/': 'photo',
  '/outils/carte-meteo/carte-au-choix/': 'photo', '/outils/carte-meteo/studio-video/': 'video', '/outils/carte-meteo/tendances-par-theme/': 'photo', '/outils/carte-meteo/tendances/': 'photo',
  '/outils/carte-meteo/video/': 'video', '/outils/climat-2100/': 'photo', '/outils/coefficients-maree/': 'video', '/outils/dicrim/': 'photo', '/outils/eau-qui-manque/': 'photo',
  '/outils/gelees-et-canicules/': 'video', '/outils/graph/': 'photo', '/outils/le-66-en-chiffres/': 'video', '/outils/neige-3d/': 'video', '/outils/neige-france/': 'video',
  '/outils/neige-noel/': 'video', '/outils/observations-en-direct/': 'photo', '/outils/ombres-europe/': 'video', '/outils/pluies-et-secheresses/': 'video',
  '/outils/probabilite-neige/': 'video', '/outils/releves-en-direct/': 'photo', '/outils/tab-val/': 'photo', '/outils/temperature-mondiale/': 'video',
  '/outils/temperatures-en-direct/': 'photo', '/outils/vagues-chaleur-froid/': 'video',
};

/** Ce que l'outil exporte : « photo » (image seule), « video » (image et vidéo), null pour une page à consulter ou une page d'accueil. */
export function sortieDe(e: Entree): 'photo' | 'video' | null {
  if (e.externe) return null;
  // Cartes du Studio et affiches de la page Actu : JPG, vidéo MP4 et GIF.
  if (/^\/outils\/(actu\/)?\?carte=/.test(e.href)) return 'video';
  return SORTIES_PAGES[e.href.split(/[?#]/)[0]] ?? null;
}

/** Libellé et logo de chaque adresse (favoris, outils récents). Première occurrence gagnante. */
export const PAR_ADRESSE: Map<string, Entree> = new Map();
for (const e of TOUTES_ENTREES) if (!PAR_ADRESSE.has(e.href)) PAR_ADRESSE.set(e.href, e);

/** Ancienne adresse du Studio Presse (favoris, récents, liens gardés) ramenée à la page des outils. */
export const adresseActuelle = (href: string) => href.replace(/^\/outils\/studio-presse\/(?=\?|$)/, '/outils/');

/** Nom d'une carte du Studio, tel que dans le menu. */
export const nomCarteStudio = (carte: string) =>
  PAR_ADRESSE.get(versCarteStudio(carte))?.libelle.replace(/^\P{L}+/u, '') ?? TABLEAUX_JOURS.find((t) => t.studio === carte)?.court ?? carte;

/** Minuscules sans accents, pour la recherche. */
export const normaliser = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’']/g, ' ')
    .toLowerCase();

/** Adresse sans ancre ni paramètres, sans barre finale : pour repérer la page ouverte. */
export const cheminDe = (href: string) => href.split('#')[0].split('?')[0].replace(/\/$/, '') || '/';
