# Refonte du Studio Presse : plan de travail

À lire avec `01-audit-inventaire.md` et `maquette.html` (à ouvrir dans le navigateur ; le bouton « Production » montre l'espace à trois colonnes).

## Principe

On change l'habillage et la navigation, pas les moteurs. Chaque lot est un commit séparé, testé en local
(`npm run typecheck`, `npm test`, rendu vérifié dans Edge) avant d'être poussé. Aucune adresse ne disparaît.

## Les lots

**Lot 1 : un catalogue unique des outils**
`src/lib/studio/catalogue.ts` : chaque outil y figure une fois (libellé, famille, adresse, mots-clés comme « tramontane » ou « pare-brise »).
Les trois menus actuels et la recherche lisent ce fichier. Ajouter un outil ne demande plus qu'une ligne.
Le test vérifie que chaque adresse du catalogue mène à une page qui existe et qu'aucune entrée des anciens menus ne s'est perdue.

**Lot 2 : la nouvelle coquille**
Menu latéral par familles, repliable en icônes, tiroir sur téléphone à la place des 80 boutons.
Barre du haut : recherche (Ctrl K) sur tous les outils et les 90 cartes, territoire, mode sombre.
Favoris repris tels quels (`mo:favoris`), outils récents ajoutés.

**Lot 3 : un territoire pour tous les outils**
Une mémoire commune (`mo:territoire`). `useZone` la lit en premier ; à la première visite il reprend l'ancienne mémoire de l'outil.
Le sélecteur lui-même ne change pas.

**Lot 4 : le tableau de bord**
« Bonjour, voici vos sujets météo du jour » : chiffres du jour en tête, sujets à la une, à surveiller, ce jour dans l'histoire,
sujets de saison, reprendre. Tout vient des calculs déjà faits par le Studio. Quand une source ne répond pas, son bloc disparaît, sans valeur inventée.
Chargement à la demande : les sources d'un bloc ne sont lues que quand le bloc s'affiche.

**Lot 5 : composants communs**
Boutons, champs, panneau de réglages, aperçu, export, messages d'erreur et de chargement dans `src/components/ui/`.
Le rouge et les couleurs des familles deviennent des variables Tailwind. Les outils sont repris un par un, en commençant par Actu et le Studio.

**Lot 6 : l'espace de production**
Aperçu au centre, réglages à droite, panneaux masquables. Sélecteur de format rapide (presse, site, Facebook, Instagram, TikTok, YouTube, Shorts, TV).

**Lot 7 : modèles par journal et historique des productions**
Réglages enregistrés (logo, couleurs, typo, signature, format), puis historique des exports en base. Lot qui touche Prisma : à valider à part.

**Lot 8 : téléphone et tablette, tests de non-régression, mise en ligne**

## Ce qui reste hors de la refonte

Les fonctions absentes (foudre, satellite, quiz supplémentaires…) restent dans la feuille de route de l'audit : pas de bouton tant qu'elles n'existent pas.

## Avancement

**31/12/2026, branche `refonte-studio` (rien sur `main`)**
- Lots 1 à 3 faits. 173 outils au catalogue (`src/lib/studio/catalogue.ts`) et 11 sites liés, en 13 familles ; chaque famille a sa page
  (`/outils/famille/<famille>/`). Le menu latéral ne montre que les outils principaux, la page de la famille et la recherche montrent tout.
- Anciens menus supprimés (`MenuHaut`, `MenuLateral`, `NavPagesDeTravail`, `GrilleOutils`). Favoris repris (`mo:favoris`).
- Territoire commun `mo:territoire`, visible et modifiable dans la barre du haut ; l'ancienne mémoire de chaque outil est reprise à la première visite.
- Tests : `selftest-catalogue` ajouté. `selftest-planning-posts` échoue déjà sur `main` (post du 31/12 « Il y a 60 ans : … »,
  espace avant les deux-points), sans lien avec la refonte.
- Décision : le tableau de bord ira à `/outils/` (lot 4) ; la liste actuelle de tous les outils restera accessible.
- Lot 4 fait. Tableau de bord à `/outils/` (`src/components/studio/TableauDeBord.tsx`) : à la une (3 sujets), chiffres du jour et de la veille,
  autres sujets, à surveiller, ce jour dans l'histoire, reprendre (récents et favoris), accès rapides, familles. Une seule source
  (`/api/studio-presse/`), filtrée par numéro de département, sans les contours : les autres sujets (neige, routes, mer, énergie,
  réveillon…) restent dans le Studio Presse complet. Si la source manque, un message remplace les blocs de données, le reste s'affiche.
- La liste de tous les outils est passée à `/outils/tous/`. « Créer la carte » ouvre `/outils/studio-presse/?carte=…` ; nouveau
  paramètre `&episode=` pour ouvrir la Rétrospective sur un épisode. Fonctions mises en commun : `zone-de-travail.ts`, `sujets-anniversaires.ts`.
- Lot 5 fait. `src/components/ui/` : styles communs (boutons, pastilles, champs, blocs), chargement, message d'erreur, bouton Copier.
  Les 114 classes `-[#e00020]` des outils sont passées à `brand` (même rouge en clair, plus lumineux en sombre). Les couleurs
  dessinées dans les affiches (canevas, styles en ligne) n'ont pas changé. Correction au passage : les couleurs du thème avec
  opacité (`bg-primary/10`, `border-primary/30`…) ne produisaient aucune classe ; elles passent par `color-mix`.
- Lot 6 fait. `EspaceProduction` (cartes à gauche, outil au centre, publication à droite, panneaux masquables, repliables sur
  téléphone ; trois colonnes à partir de 1536 px, publication seule à droite dès 1280 px) dans le Studio Presse quand une carte est
  ouverte. Le choix du format commun (26 outils) propose les destinations Presse, Site, Facebook, Instagram, TikTok, YouTube,
  Shorts, TV, chacune reliée à l'un des quatre formats existants ; la dernière destination est gardée (`mo:destination`).
  Les outils qui ont leur propre choix de format (tableaux J-1/J0…) le gardent.
- Lot 8 (en partie). Compilation de production complète réussie (136 pages ; `/outils/` 210 Ko au premier chargement, le Studio
  Presse 770 Ko). Rendus vérifiés à 390, 1440 et 1920 px, clair et sombre. Reste : lot 7 (à décider), puis fusion dans `main`
  et mise en ligne, avec l'accord de Franck.
- 31/12/2026, 17h31 : lots 1 à 6 en ligne (accord de Franck), `main` = 64ce014.
- Lot 7 fait (branche `refonte-studio`). Décision de Franck : modèles gardés sur le serveur. Pas de Prisma (la base n'est pas
  utilisée en production) : fichier `data/studio-modeles.json`, comme `data/comptes.json` (hors de Git, gardé d'une mise en ligne
  à l'autre). Un espace par compte personnel ; le mot de passe commun partage l'espace « commun ». API `/api/studio/modeles/`
  (session vérifiée, origine vérifiée, débit limité), formes et vérifications dans `src/lib/studio/modeles.ts`.
  Un modèle = nom, territoire, logo, destination (format). Le logo commun (`mo:logo`) vaut pour les 8 outils au choix de logo
  simple (Studio Presse, Actu, tableaux, observations et températures en direct, Climat 2100, Neige 3D, Ombres) ; les autres
  gardent leur logique (logo du 66 automatique…). Le format s'applique aux 26 outils du choix commun, pas à ceux qui ont leurs
  propres boutons (Palmarès, tableaux J-1/J0…). Historique : chaque image ou vidéo téléchargée (lien `download` d'un fichier
  fabriqué dans la page) est notée avec l'outil, le territoire et l'heure, 300 au plus ; les CSV n'y sont pas.
  Page `/outils/mes-modeles/`, bloc dans le panneau Publication du Studio Presse et dans le tableau de bord.
  Couleurs, typographie et signature des affiches ne sont pas dans les modèles : chaque outil les règle à sa façon.
