# Météo Outils : calculateurs météo, climat, assurance et risques naturels

SaaS français de petits outils gratuits, chacun servi comme landing page SEO autonome.
Next.js 15 (App Router) · TypeScript · Tailwind CSS · Prisma/PostgreSQL (optionnel au MVP).

## Démarrage rapide

```bash
npm install
cp .env.example .env        # ajuster au besoin
npm run dev                 # http://localhost:3000
npm test                    # auto-tests des calculs et du contenu
npm run build && npm start  # production
```

Sans base de données, **tout le site fonctionne** (outils, SEO, recherche, embed). La base ne sert qu'à l'administration éditoriale (`/admin`).

Avec base (admin) :
```bash
# DATABASE_URL, ADMIN_USER et ADMIN_PASSWORD (12 caractères minimum) dans .env
npx prisma db push
```
Puis ouvrir `/admin/` (authentification HTTP Basic). Sans `ADMIN_PASSWORD`, `/admin` répond 404.

> npm récent peut bloquer les scripts d'installation : si `prisma generate` n'a pas tourné, lancez `npx prisma generate`.

## Architecture

```
src/
  lib/tools/
    types.ts            contrat d'un outil (champs, calcul, SEO, FAQ…)
    engine.ts           validation + exécution, partagés client/serveur
    registry.ts         REGISTRE CENTRAL des outils (ajouter un outil = 1 fichier + 1 ligne)
    defs/*.ts           les 29 outils
    categories.ts       5 rubriques + outils prévus
    resolve.ts          fusion registre + surcharges admin (base de données)
  lib/weather/provider.ts   interface abstraite des fournisseurs météo (aucun branché)
  components/ToolRunner.tsx moteur d'affichage générique (formulaire, résultat, copie, impression, partage, historique local)
  app/(site)/               accueil, /[thème]/[page]/ (outil), /[thème]/ (hub), /outils/ (liste), admin, pages légales
  app/embed/[slug]/         version intégrable (iframe / WordPress)
  app/api/calculate/        API de calcul validée côté serveur (rate limit + contrôle d'origine)
prisma/schema.prisma        ToolOverride (MVP) + User/Calculation/ClaimFile/MonitoredSite (préparés, non utilisés)
```

### Les 3 couches de données météo (séparées)
1. **Calculs sur données saisies** : `src/lib/tools`, aucun réseau, aucun coût.
2. **Données météo par API** : implémenter `WeatherProvider` dans `src/lib/weather/provider.ts` (côté serveur, clé dans `WEATHER_API_KEY`).
3. **Historique professionnel / relevés certifiés** : `HistoricalProvider` (même fichier).

Aucun fournisseur n'est branché et aucune donnée factice n'est affichée. Les outils grêle, tempête et BTP demandent donc les valeurs météo à l'utilisateur.

## Pages SEO
Chaque outil génère : `title`, `meta description`, canonical, Open Graph, fil d'Ariane (HTML + JSON-LD), JSON-LD `WebApplication` + `FAQPage` + `BreadcrumbList`, sitemap, liens vers outils associés. Les pages sont pré-rendues (ISR, 1 h).

## Sécurité et RGPD
- Validation identique client/serveur (`engine.ts`), nettoyage des textes, React échappe le rendu, JSON-LD avec `<` échappé.
- CSRF : Server Actions (contrôle d'origine natif) + contrôle `Origin` sur l'API. Rate limiting en mémoire (à remplacer par Redis en multi-instances).
- En-têtes : CSP, HSTS, `X-Frame-Options` (sauf `/embed`), `nosniff`, `Referrer-Policy`, `Permissions-Policy`.
- Admin : Basic Auth par middleware, `noindex`. Aucune clé côté client.
- Aucun cookie, pas de compte, calculs dans le navigateur, historique en `localStorage` (10 entrées, effaçable), géolocalisation facultative et non transmise.
- `/confidentialite/` est un **modèle** à faire relire par un juriste avant mise en ligne.

## Déploiement
- **Production (VPS)** : automatique à chaque envoi sur `main`. GitHub Actions ([.github/workflows/deploy.yml](.github/workflows/deploy.yml)) construit le site, envoie le dossier `.next` sur le VPS et redémarre PM2 (`outils-meteo`) ; si le site ne répond plus, l'ancienne version est remise en place. Secrets GitHub requis : `VPS_HOST`, `VPS_USER`, `VPS_SSH_KEY_B64`. Secours manuel sur le VPS : `./deploy.sh`.
- **Node** : `npm ci && npm run build && npm start` (sortie `standalone` disponible : `node .next/standalone/server.js`).
- **Docker** : `docker compose up --build` (Postgres inclus), puis `docker compose exec web npx prisma db push`. Définir `ADMIN_PASSWORD` et `NEXT_PUBLIC_SITE_URL` (figée au build).

## Intégration WordPress
Voir [docs/WORDPRESS.md](docs/WORDPRESS.md). Ajout d'un outil : [docs/ADD_TOOL.md](docs/ADD_TOOL.md).

## Limites connues et suite
- L'admin édite textes, FAQ, CTA, sources, activation ; les **catégories** et les **champs** se modifient dans le code.
- Le CTA pointe vers `/attestation-meteo/`, page d'attente : à remplacer par votre vrai service.
- Comptes, PDF, abonnements, alertes, export CSV, API pro : schéma Prisma préparé, rien d'implémenté (volontairement hors MVP).
- Barèmes grêle et tempête : modèles pédagogiques propres à l'outil, non normatifs. À faire valider par un expert avant toute promesse de précision.
- Pas d'image Open Graph (à ajouter via `app/opengraph-image.tsx`), pas de Lighthouse mesuré. Les pages sont statiques, ~129 kB de JS au premier chargement.
- i18n : contenus en français dans les définitions ; extraire vers des dictionnaires (ex. `next-intl`) le moment venu.

## URLs

Structure par thème, pensée pour `outils.alertes-meteo.com` :

| URL | Outil |
|---|---|
| `/pluie/mm-en-litres/` | mm de pluie en litres |
| `/vent/convertisseur/` | convertisseur de vent |
| `/orages/distance/` | distance d'un orage |
| `/temperature/ressentie/` · `/temperature/indice-chaleur/` | température ressentie, indice de chaleur |
| `/humidite/point-de-rosee/` | point de rosée |
| `/assurance/degats-grele/` · `/assurance/degats-tempete/` · `/assurance/indemnisation/` | assurance |
| `/btp/intemperies/` | intempéries BTP |
| `/climat/empreinte-carbone/` | empreinte carbone d'un trajet (facteurs ADEME) |
| `/pression/` `/neige/` `/soleil/` `/chauffage/` + `/pluie/`, `/temperature/`, `/humidite/`, `/risques/` | 18 outils ajoutés le 2026-09-20 : voir chaque hub |

Chaque outil déclare son `path` (`/<thème>/<page>`) ; `slug` reste l'identifiant interne stable (API, embed, WordPress, admin).
Les hubs `/pluie/`, `/assurance/`, `/meteo/`… listent les outils (définis dans `src/lib/tools/hubs.ts`) ; un hub sans outil est en `noindex` et hors sitemap.
Thèmes réservés (ne pas utiliser comme premier segment) : `admin`, `api`, `embed`, `outils`, `confidentialite`, `attestation-meteo` (vérifié par `npm test`).

## Déploiement en production (VPS OVH)
Site : https://outils.alertes-meteo.com (nginx → PM2 `outils-meteo`, port 3001, dossier `/home/ubuntu/outils-meteo`).
Mise à jour après un `git push` : se connecter au VPS puis lancer `./deploy.sh`.
Le `.env` du serveur n'est pas dans Git (`NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_SITE_NAME`, et pour l'admin `DATABASE_URL`, `ADMIN_PASSWORD`).

### Administration en production
Postgres est installé sur le VPS (écoute locale uniquement, base `outils`, schéma appliqué avec `npx prisma db push`). `DATABASE_URL` et `ADMIN_USER` sont dans le `.env` du serveur.
L'admin reste **désactivée (404)** tant que `ADMIN_PASSWORD` (12 caractères minimum) n'est pas défini dans ce `.env`. Pour l'activer :
```bash
ssh ubuntu@152.228.131.140
nano /home/ubuntu/outils-meteo/.env     # ajouter une ligne : ADMIN_PASSWORD=votre-mot-de-passe-long
pm2 restart outils-meteo --update-env
```
Puis ouvrir https://outils.alertes-meteo.com/admin/ (identifiant `admin`, authentification HTTP Basic). Sauvegarde de la base : `sudo -u postgres pg_dump outils > outils.sql`.

## Carte météo France (`/outils/carte-meteo/`)
Générateur de carte des températures et rafales, hors registre d'outils (éditeur interactif avec export d'image, pas un calculateur à formulaire) : page `src/app/(site)/outils/carte-meteo/`, composants `src/components/carte-meteo/`, données et calculs `src/lib/carte-meteo/`.
- **Affichage immédiat** : la page est rendue à chaque requête avec les prévisions du jour (Harmonie, après-midi) ; le navigateur retente si le chargement serveur a échoué.
- **Données** : les paquets départementaux publiés par les pipelines d'alertesmeteo-hub (branche `data`) : Harmonie = AROME 0,01° de Météo-France (`arome-meteofrance`, pas horaire sur 48 h, d'où J+1 au maximum) et CEP = ECMWF IFS (`cep`, pas de 3 h, jusqu'à J+6). Aucun service tiers. Lecture et extraction dans `src/lib/carte-meteo/sources.ts` : un point par département (la commune la plus proche de son centre) et ~30 villes par département, mis en cache en mémoire et sur disque (`/tmp/outils-carte-meteo`) tant que le passage du modèle (`run_time` de l'index) ne change pas. `GET /api/carte-meteo/previsions/?modele=harmonie|cep&date=AAAA-MM-JJ`.
- **Après-midi** = 12 h-18 h locales : température maximale, rafales maximales (affichées à partir de 60 km/h, 35 km/h en vue département, seuil réglable ; nombre au choix : aucune, les 4 / 8 / 12 plus fortes ou toutes — par défaut les 4 plus fortes en France et région, toutes en vue département), picto du modèle. Rafales dessinées en SVG (`BadgeVent` dans `CarteRendu.tsx`, couleurs et angle dans `vent.ts`) : pastille « flèche + valeur » ou rond fléché, colorés selon la force (bleu < 50, jaune, orange ≥ 70, rouge ≥ 90, violet ≥ 110 km/h), la flèche pointant dans le sens où souffle le vent, au degré près. Case **Ressenti (windchill) avec le vent** : sous chaque indicateur de vent, la température ressentie (formule d'Environnement Canada, comme les classements), calculée avec la température affichée (donc modifiable) et le vent moyen à l'heure de la rafale maximale (`ventMatin` / `ventApresMidi` / `ventJournee` du point). **Journée** : mini/maxi et rafales du jour.
- **Zone** : France, région ou département ; seule la zone choisie est affichée et la vue est cadrée dessus (projection Web Mercator, `projection-france.ts`). Seule la vue France affiche les moyennes Nord et Sud (pas de pavé « Moyenne » en région). En vue **département**, les points sont des communes du paquet départemental (les plus peuplées, puis celles qui comblent les zones vides) ; `GET /api/carte-meteo/previsions/?modele=…&date=…&dep=29`.
- **Nombre de pictos et de T°** : Léger / Moyen (défaut) / Élevé. France « Moyen » (matin et après-midi) : les 35 points de la carte de référence, à la même place (`CAPTURE_FRANCE`), température « 15° » en gras au-dessus du picto ; la journée (mini / maxi) garde la grille. Après-midi : case « avec mini et maxi » (picto de l'après-midi, mini et maxi de la journée). Sous la carte du jour, une 2e carte France pour demain après-midi avec mini et maxi (préchargée côté serveur), exportable à part. France et régions : 30 % / 60 % / 100 % des départements, choisis pour être répartis régulièrement (`echantillonnage.ts`), plus toujours le plus chaud, le plus froid et les rafales à signaler (arrondies de 5 en 5 km/h ; en vue France, un département à rafale absent de la grille remplace le nœud voisin). Département : 7 / 14 / 18 villes (Pyrénées-Orientales : 7 / 10 / 18, réglable par département dans `AJUSTEMENT_VILLES`). Sur les cartes de région et de département, températures 15 % (départements : 23 %) et pictos 5 % plus grands qu'en vue France (`.cmap-local`, `ECHELLE_*_LOCAL`, `ECHELLE_TEMP_DEPARTEMENT`). Tout picto peut être retiré de la carte : croix rouge au survol (absente de l'image exportée), sans ville de remplacement ; « Réafficher les pictos retirés » les remet (par zone).
- **Aucun chevauchement** (`placement.ts`) : un marqueur (picto, température, pastille de rafale, nom) qui en gêne un autre, ou le logo, la date ou les moyennes, est décalé au plus près ; s'il n'y a pas de place, il est remplacé par un candidat en réserve. Les cartes très chargées (France « élevé ») affichent donc moins de points que le pourcentage visé. La pastille de rafale reste collée à son picto : dessous, sinon dessus (le picto peut se décaler un peu avec elle), à droite ou à gauche en dernier recours ; sans aucune place, elle est masquée. En vue département, afficher les rafales ne change pas les villes placées (aucun picto ne disparaît).
- **Pictos** : jeu automatique au choix (emojis par défaut, sur toutes les zones et la page des 16 jours), emojis ou images fournies (`public/pictos`, correspondance code météo → image dans `pictos.ts`) ; chaque picto reste modifiable en cliquant dessus.
- **Deux cartes sur la page** : la carte de France du jour, puis celle des Pyrénées-Orientales (66) pour demain, préréglée (`reglages`, `initialVilles` du composant `CarteMeteo`) et chargée côté serveur ; chaque carte a ses propres réglages (au-dessus), son menu (pictos, textes, logo, export) et son export.
- **Fond** : tuiles de la Géoplateforme de l'IGN (photographies aériennes ORTHOIMAGERY.ORTHOPHOTOS et plan hydrographique HYDROGRAPHY.HYDROGRAPHY, Licence ouverte, sans clé), chargées dans le navigateur (`src/lib/carte-meteo/tuiles.ts`) ; l'export JPG les convertit en données locales (`ExportJpg.ts`). Contours : IGN Admin Express (Licence ouverte Etalab) via le projet france-geojson.
- **Export JPG** : 1920 × 1080, côté navigateur (`html-to-image`). Les couleurs des tracés SVG sont des attributs (pas des classes CSS), sinon elles disparaissent à l'export.

## Classements des stations (`/classements/`)
Tableaux en direct des stations Météo-France (métropole + Corse), rendus côté serveur :
- **TX** provisoires (8 h → 8 h locales), 06-18 UTC, 18-06 UTC, finales, et classement des records provisoires de TX ;
- **TN** provisoires (20 h → 8 h locales), 06-18 UTC, 18-06 UTC, finales ; colonnes windchill et humidex ;
- **ensoleillement**, **pluie** 1 h, depuis 6 h UTC (avec records), 24 h, 48 h et 72 h glissantes ;
- **vent** moyen et vent max. (vent moyen 10 min le plus fort, le paquet horaire ne fournit pas les rafales) sur 1, 24, 48 et 72 h, et **rafales** (raf10 du paquet 6 min v2 : dernier relevé, 1 h, 24/48/72 h ; repli SYNOP) ;
- **conditions atmosphériques** : pression mer et variations sur 3, 12, 24 h, humidité, visibilité, hauteur de neige, ensoleillement sur 24 h ;
- **point de rosée**, **windchill** et **humidex** avec leurs échelles de risque ;
- **normales et records** : écarts aux TX/TN moyennes du mois (finales ou 24 h glissantes) et aux records mensuels et absolus (données `normals`, `monthly`, `absolute` de `data/records.json`).

Filtres : région (ou classement par région), évolution de la T° sur 1 h et 24 h, altitude max., stations secondaires (Pack ETENDU), stations amateurs, affichage de l'altitude, tri par département, records mensuels et absolus, date de début des mesures.

WordPress : shortcode `[classement_meteo type="tx-prov"]` (voir docs/WORDPRESS.md), servi par `/embed/classements/`.
Configuration (serveur) : `METEOFRANCE_API_KEY` (portail-api.meteofrance.fr : souscrire les API « Observations » et « Paquet Observations » dans la même application, une seule clé suffit ; sinon `METEOFRANCE_PAQUET_API_KEY` et `METEOFRANCE_OBS_API_KEY`). Le cache (`.cache/obs`) garde 96 h : le paquet horaire ne couvre que 24 h, les cumuls 48 h et 72 h se complètent après 2 à 3 jours de fonctionnement (colonne « heures »). Normales 1991-2020 et records : récupérés automatiquement du dépôt climato (fiches climatologiques Météo-France, ~1 455 stations, cache 7 jours, `CLIMATO_DATA_URL`) ; `data/records.json` (modèle `data/records.example.json`) les complète ou les corrige station par station. Amateurs : flux JSON `AMATEUR_OBS_URL`. Sans clé, la page l'indique et n'affiche aucune donnée.
Code : `src/lib/obs/` (calculs purs testés dans `rankings.ts`, source `meteofrance.ts`, cache `store.ts`).

## Records de température en direct (`/outils/records-temperature/`)
Carte, tableau et archives des stations qui battent un record de température ou s'en approchent à moins de 1 °C, pour toute la France : chaleur (TX), froid (TN) et nuits tropicales (TN d'au moins 20 °C, record = TN la plus haute) ; records absolu, du mois, de la quinzaine et du jour ; filtres de famille, de catégorie, de région, de département, de réseau principal et d'année d'ouverture ; recherche d'une station ; jour au choix ; export JPG 1920 × 1080 ; lien partageable (jour et réglages dans l'adresse).
- **Données** : fichiers JSON du pipeline `alertesmeteo-hub/harmonie-knmi` (script `generer_records_temperature.py`, branche `observations`, dossier `records_temperature`, Météo-France, Licence Ouverte Etalab 2.0) : `index.json` (mois archivés, jours provisoires, couverture), `live.json` (jour en cours, relevés horaires, valeurs provisoires), `provisional/AAAA-MM-JJ.json` (jours récents pas encore contrôlés), `archive/AAAA-MM.json` (mois, 2 à 12 Mo). Aucun appel depuis le navigateur : `src/lib/records-temperature/source.ts` lit les fichiers côté serveur (cache mémoire 2 min pour le direct, 20 min pour les archives récentes, un mois archivé est découpé jour par jour) ; l'adresse de base se change avec `RECORDS_TEMPERATURE_URL`.
- **Page** : `src/app/(site)/outils/records-temperature/` (rendue côté serveur à chaque requête, avec le cache mémoire de `source.ts`), composants `src/components/records-temperature/` (carte SVG 1280 × 720 dans `CarteRecords.tsx`, filtres et tableau dans `RecordsTemperature.tsx`), API `GET /api/records-temperature/jour/?date=AAAA-MM-JJ` (limitée à 60 requêtes par minute et par adresse), calculs purs testés dans `src/lib/records-temperature/` (`logique.ts`, `conversion.ts`, `zones.ts`) par `scripts/selftest-records-temperature.ts` (lancé par `npm test`).
- **Records menacés** (onglet de la même page, `?vue=menaces`) : prévisions de nos modèles (AROME, ARPEGE, ICON, CEP) ramenées à chaque station et comparées à ses records pour demain et après-demain. Données : `menaces.json` de la branche `records-menaces-data` de `alertesmeteo-hub/harmonie-knmi` (script `generer_records_menaces.py`, workflow `update-records-menaces.yml`, toutes les 3 heures ; adresse de base `RECORDS_MENACES_URL`), lues côté serveur (cache mémoire 5 min) par `chargerMenaces()` ; API `GET /api/records-temperature/menaces/`. « Probable » : la médiane des modèles atteint le record ; « possible » : elle en est à moins de 0,67 σ (σ = 1,8 °C demain, 2 °C après-demain, recalculé quand l'historique des écarts le permet) ou un modèle l'atteint ; une nuit tropicale exige 20 °C. Les prévisions sont corrigées de l'altitude (6,5 °C par km pour la maximale, 1 °C par km pour la minimale) et de l'écart constaté les jours précédents (mémoire `etat.json` du pipeline). Par défaut, seules les stations de 30 ans de mesures et plus sont affichées (`ANNEES_SERIE_LONGUE`). Le serveur écarte les jours déjà passés d'un fichier ancien ; la page avertit au-delà de 12 h sans mise à jour.

## Nuits tropicales (`/outils/nuits-tropicales/`)
Nombre de nuits tropicales (température minimale d'au moins 20 °C) par station et par année : carte et classement d'une année (l'année en cours comparée à une date commune, ou jusqu'au dernier relevé pour les stations principales), évolution du nombre moyen de nuits depuis 1950 sur un panel de stations de basse altitude (barres annuelles, moyennes par décennie, référence 1991-2020), historique d'une station au choix ; filtres de région et de département, recherche, export JPG 1920 × 1080, lien partageable.
- **Données** : `stations.json` et `indicateur.json` de la branche `nuits-tropicales-data` de `alertesmeteo-hub/harmonie-knmi` (script `generer_nuits_tropicales.py`, workflow `update-nuits-tropicales.yml`, une fois par jour ; branche force-poussée à chaque calcul, sans historique), construits à partir des relevés quotidiens du dépôt `alertesmeteo-hub/climato` (Météo-France, Licence Ouverte Etalab 2.0). Les données contrôlées de la plupart des stations s'arrêtent environ trois semaines avant la date du jour : les stations sont comparées à une date commune (`jusqu_au`), et les stations principales (complétées par le SYNOP) ont en plus un comptage jusqu'au dernier relevé (`derniere`). Une année n'est comptée que si 85 % de ses jours ont une minimale. Séries non homogénéisées. Lecture côté serveur par `src/lib/nuits-tropicales/source.ts` (cache mémoire 30 min ; adresse de base `NUITS_TROPICALES_URL`).
- **Page** : `src/app/(site)/outils/nuits-tropicales/` (rendue côté serveur), composants `src/components/nuits-tropicales/` (cadre exportable `Cadre.tsx`, carte `CarteNuits.tsx`, barres annuelles `Barres.tsx`, vues et tableau `NuitsTropicales.tsx`), calculs purs testés dans `src/lib/nuits-tropicales/` (`logique.ts`, `conversion.ts`) par `scripts/selftest-nuits-tropicales.ts` (lancé par `npm test`).
- **Corse** : les fichiers la rangent sous le code de département `20` (le jeu quotidien de Météo-France ne distingue pas 2A et 2B) ; la carte porte deux contours (`2A`, `2B`) rattachés à ce code (`zones.ts`).
- **Pièges** : les valeurs du jour sont provisoires (maximales et minimales des relevés horaires) ; un jour d'archive couvert par moins de la moitié des stations est écarté (données quotidiennes en retard) ; les séries sont brutes, non homogénéisées ; les couleurs de la carte sont des attributs SVG, pas des classes CSS (sinon elles disparaissent à l'export JPG).

## Sources des données
Les facteurs d'émission de l'outil `/climat/empreinte-carbone/` sont extraits de l'API publique ADEME (Base Empreinte®, data.ademe.fr) et stockés dans `src/lib/tools/data/ademe-transport.ts`, avec l'identifiant ADEME de chaque facteur. Ils sont datés de l'export (2026-09-19) : à régénérer périodiquement, la base étant révisée régulièrement.
