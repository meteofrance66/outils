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
