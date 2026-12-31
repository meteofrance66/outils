# Refonte du Studio Presse : audit et inventaire

État au 31 décembre 2026, sur le commit `33cf116`.

## 1. Sauvegarde

- Étiquette git locale `avant-refonte-studio-2026-12-31` posée sur `33cf116`. Elle n'est pas poussée.
  Retour arrière complet : `git checkout avant-refonte-studio-2026-12-31`.
- Les fichiers non suivis du dossier (scripts `*.py`, `.bat`, `modele-*.html`, `sorties/`) ne sont pas touchés par la refonte.
- Rappel : un `git push` sur `main` met le site en ligne tout seul (le VPS3.1 récupère `main` toutes les 5 minutes).
  Il n'existe pas d'environnement de test en ligne aujourd'hui (voir § 7).

## 2. Le socle technique

| Élément | Constat |
| --- | --- |
| Cadre | Next.js 15 (App Router), React 19, Tailwind 3, Prisma |
| Accès | `src/middleware.ts` : mot de passe du site ou compte personnel, `/admin` en HTTP Basic. Rien à changer. |
| Mode sombre | Déjà là (`ThemeToggle`, classe `dark`, clé `mo:theme`) |
| Pages d'outils | 41 pages sous `/outils/` |
| Calculateurs | 29 (`src/lib/tools/defs/`), rangés en 5 catégories et 9 thèmes |
| API | une soixantaine de routes sous `src/app/api/` |
| Tests | ~100 scripts `selftest-*` lancés par `npm test` |

Note sur l'adresse : la page demandée, `outils.alertes-meteo.com/actu/`, est servie par `/outils/actu/`.

## 3. Inventaire des outils

### 3.1 Les deux pages au cœur de la presse

**Studio Presse** (`/outils/studio-presse/`, `StudioPresse.tsx`, 854 lignes)
- Message d'accueil et trois sujets (`accueil-presse.ts`), sujets classés par importance, chiffres du jour et d'hier,
  histoire du jour, sujets à venir, anniversaires de la rétrospective.
- 90 cartes (`IdCarte`), rangées en 19 thèmes (`themes-presse.ts`), ouvrables par `?carte=…`.
- Sélecteur de territoire (`ChoixZone`), choix du logo (`LOGOS_PRESETS`), copie des textes.

**Actu** (`/outils/actu/`, `ActuAffiches.tsx`)
- Affiches des relevés : température en direct, maxi et mini du jour, pluie et rafales depuis minuit,
  maxi, mini, pluie, rafales et soleil d'hier, extrêmes du mois, records du jour et du mois.
- Radar de la pluie avec extrapolation à 1 h : JPG, MP4, GIF.
- Formats 4:5, 16:9, 9:16 et presse imprimée ; marées.

### 3.2 Les autres pages, rangées dans les familles demandées

Légende : ✅ existe, 🟡 existe en partie ou sous une autre forme, ⛔ n'existe pas (feuille de route, § 6).

**Observations**
- ✅ Météo en direct : `observations-en-direct`, `temperatures-en-direct`, `releves-en-direct` (super tableau), `animation-releves`
- ✅ Mini et maxi, précipitations, rafales, ensoleillement : affiches d'Actu, cartes `tx`, `tn`, `pluie`, `rafales`, `soleil`
- ✅ Gelées : cartes `premieres-gelees`, `gelee-blanche`, `jours-gel`
- ✅ Neige observée : carte `derniere-neige`, `neige-france`
- ✅ Classements et extrêmes : `/classements/`, `le-66-en-chiffres`, `records-temperature`, `palmares`

**Prévisions**
- ✅ Journalières et plusieurs jours : `carte-meteo`, `carte-au-choix`, `16-jours`, `tendances`, `tendances-par-theme`, tableaux J0/J+1
- ✅ Week-end : `carte-meteo/video`, carte `soleil-week-end`
- ✅ Neige : `probabilite-neige`, `neige-3d`, cartes `neige-semaine`, `bulletin-neige`, `pluie-neige`
- ✅ Vent : cartes `risque-tempete`, `vent-routes`, `abri-vent`
- ✅ Froid et chaleur : cartes `froid`, `jours-chaud`, `premier-40`, `surchauffe`
- ✅ Long terme : `previsions-saisonnieres`, `tendance-9-mois-france`
- 🟡 Orages : seulement la carte d'alerte « orage » de `carte-alerte`

**Climatologie**
- ✅ Bilans : `bilan-mois`, `bilan-france`, cartes `bilan-annee`, `mois-annee`, `bilan-departement`, `bilan-passe`
- ✅ Normales et écarts : cartes `ecart`, `ecart-mois`, `pluie-normale`, `fiche-climat`
- ✅ Records : `records-temperature`, cartes `record-maxi-jour`, `record-mini-jour`, « Du jamais vu » (4 cartes)
- ✅ Sécheresses : `pluies-et-secheresses`, `eau-qui-manque`, cartes `nappes`, `pluie-manque`, `sols`
- ✅ Évolution : `climat-2100`, `graph`, cartes `jours-sans-degel`, `gelees-evolution`, `pluies-extremes`, `evolution-saisons`, `duree-saisons`
- ✅ Gelées et nuits tropicales : `gelees-et-canicules`, `nuits-tropicales`
- ✅ Enneigement historique : `neige-france`, `neige-noel`
- ✅ Températures mondiales : `temperature-mondiale`, carte `el-nino`

**Radar et satellite**
- ✅ Radar des précipitations : Actu, onglet Radar d'`observations-en-direct`
- ✅ Animations : `carte-meteo/animations`, `animation-releves`
- ⛔ Radar neige, foudre, images satellites

**Mer et littoral**
- ✅ Coefficients et horaires des pleines mers (14 ports) : `coefficients-maree`
- ✅ Houle et vagues : carte `vagues` (Cerbère à Sète)
- ✅ Température de la mer : carte `temperature-mer`
- ⛔ Vent sur le littoral, bulletin maritime

**Météo pratique**
- ✅ Routes : cartes `meteo-routes`, `vacances-routes`, `verglas`, `brouillard`, `aquaplanage`, `vent-routes`
- ✅ Pare-brise givré : carte `gelee-blanche`
- ✅ Activités dehors : carte `activites` ; montagne : `neige-stations`
- ✅ Indice UV, risque de gel, verglas, BTP : calculateurs du registre
- ✅ Maison et énergie : `fissures`, `surchauffe`, `chauffage`, `confort-nuit`, `production-solaire`, `production-eolienne`
- 🟡 Qualité de l'air et pollens : sites dédiés (`air-vigilance`, `carte-pollen`), liens du menu du haut
- ⛔ Météo des plages, agriculture et jardinage

**Histoire et culture**
- ✅ Ce jour dans l'histoire : histoire du jour du Studio, anniversaires de la rétrospective
- ✅ Événements marquants : carte `retro` (canicules, froid, pluie, neige depuis 1959), carte `tempetes`
- ✅ Inondations : `calendrier-inondations`
- ✅ Noëls blancs : `neige-noel`, carte `noel-blanc` ; Nouvel An : `nouvel-an`, `reveillon`
- 🟡 Dictons : site `dicton-du-jour` et planning du Studio réseaux sociaux
- 🟡 Éphémérides : calculateur lever et coucher du soleil

**Jeux et quiz**
- ✅ Quiz météo (questions puis réponses) : carte `quiz`
- ⛔ Quiz France, quiz Pyrénées-Orientales, records à deviner, vrai ou faux, cartes à reconnaître, pronostics

**Studio de production**
- ✅ Cartes fixes : `carte-au-choix`, `carte-meteo-info`, toutes les cartes du Studio
- ✅ Animations : `carte-meteo/animations`, radar animé d'Actu
- ✅ Vidéos : `carte-meteo/video` (TikTok, Facebook, montagne, été, alertes…), `studio-video`
- ✅ Tableaux et infographies : `tab-val`, tableaux J-2/J-1/J0/J+1, palmarès
- ✅ Textes : textes des sujets, texte IA et narration (routes `texte`, `studio-narration`)
- ✅ Réseaux sociaux : `studio-reseaux-sociaux` (idées et planning), `carte-alerte`
- 🟡 Modèles graphiques : choix du logo seulement
- ⛔ Modèles enregistrés par journal, historique des productions

**Pyrénées-Orientales** : la page `pyrenees-orientales` et son sous-menu (18 liens) n'entrent dans aucune famille.
Je propose de les garder comme espace à part, en haut du menu.

## 4. Problèmes relevés

1. **Trois menus pour les mêmes pages**, rangées chaque fois autrement :
   `MenuHaut` (31 entrées et 11 liens externes), `MenuLateral` (écrans de 1280 px et plus) et `NavPagesDeTravail`.
   Ajouter un outil oblige à toucher deux ou trois listes.
2. **Sous 1280 px de large**, chaque page commence par environ 80 boutons à plat (`NavPagesDeTravail`). Sur téléphone, il faut faire défiler plusieurs écrans avant l'outil.
3. **Le territoire n'est pas partagé.** Chaque outil a sa propre mémoire (`studio-presse-zone`, `obs-radar-zone`,
   `zone-observations-en-direct`, `zone-temperatures-en-direct`, `zone-animation-releves`). Choisir l'Aude dans le Studio ne la choisit pas dans les observations.
4. **La recherche ne trouve que les 29 calculateurs.** Elle ignore les 41 pages d'outils et les 90 cartes du Studio. « Tramontane », « marées » ou « verglas » ne mènent nulle part.
5. **Les cartes pratiques n'ont pas de page à elles.** Elles s'ouvrent par `?carte=` dans le Studio, au milieu d'une page très longue.
6. **La page du Studio charge tout d'un coup** : environ 35 chargements de données au démarrage, même si on ne regarde qu'un sujet.
7. **Styles recopiés.** Le rouge `#e00020` est écrit en dur 89 fois ; les classes de boutons (`boutonSimple`, `boutonCarte`) et les panneaux de réglages sont refaits outil par outil.
8. **Rien ne garde la trace du travail** : ni outils récents, ni dernières productions, ni modèle de réglages par journal.

## 5. À conserver impérativement

- Toutes les adresses actuelles, `?carte=…`, `?zone=…`, `?format=…`, `#ancres` compris (utilisées dans les favoris, les planning de posts et les liens partagés).
- Les favoris déjà enregistrés dans les navigateurs (`mo:favoris`).
- Le sélecteur de territoire tel qu'il est : France, grandes zones, régions, départements, massifs, zones personnalisées. Seule sa mémoire change.
- Les moteurs de calcul et de rendu (`src/lib/carte-meteo/*`, routes API) : la refonte ne touche que l'habillage et la navigation.
- Les règles d'écriture déjà en place (°C collé, heures en 7h00, ordre des modèles, contrôle qualité des cartes d'alerte).
- `/embed/` et les cartes intégrées sur d'autres sites.

## 6. Feuille de route (fonctions absentes, sans bouton dans le menu)

| Fonction | Ce qu'il faudrait | Difficulté |
| --- | --- | --- |
| Historique des productions | enregistrer chaque export (titre, outil, zone, date, vignette) en base | moyenne |
| Modèles par journal | réglages enregistrés : logo, couleurs, typo, signature, format | moyenne |
| Outils récents | mémoire dans le navigateur | faible |
| Foudre | source d'impacts (Blitzortung ou Météorage) à choisir | élevée |
| Images satellites | EUMETSAT ou Météo-France, droits à vérifier | élevée |
| Radar neige | type de précipitation du radar Météo-France | moyenne |
| Vent sur le littoral, bulletin marine | modèles déjà lus + points côtiers | moyenne |
| Météo des plages | mer + UV + vent + vagues, déjà disponibles | faible |
| Agriculture et jardinage | gel, pluie, sols, degrés-jours déjà disponibles | moyenne |
| Quiz France et 66, records à deviner, vrai ou faux | à partir des données de records et de la rétro | moyenne |
| Cartes à reconnaître, pronostics | jeu à concevoir | élevée |
| Orages prévus | CAPE et pluie des modèles | moyenne |
