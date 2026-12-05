# Icônes 3D de l'accroche vidéo

Les jeux à images 3D du menu « Icônes de l'accroche » (outil vidéo, `/outils/carte-meteo/video/` ; les jeux de l’âne sont en tête, le premier par défaut) affichent des images PNG.
Tant qu'une image manque, **l'emoji correspondant la remplace** : on peut donc ajouter les images une par une.

Les menus « Icône du haut » et « Icône du bas » permettent aussi de choisir chaque image séparément, quel que soit le jeu.

## Où déposer les images

Dossier : `public/accroche-3d/`. Il faut un fichier par icône, nommé **exactement** comme dans le tableau ci-dessous (en minuscules, sans accent, extension `.png`).
Envoyez ensuite le dossier sur GitHub : l'image apparaît dans la vidéo dès la mise en ligne suivante.

Les images générées gardent souvent des franges presque transparentes autour du dessin, et leur corps n'est pas tout à fait opaque.
Le script `scripts/nettoyer-icone-3d.py` corrige ces deux défauts, puis recadre et centre l'icône en 1024 × 1024 :
`python scripts/nettoyer-icone-3d.py image-recue.webp public/accroche-3d/soleil.png` (il demande Pillow, NumPy et SciPy).

## Format des images

- PNG à **fond 100 % transparent**, carré, de **1024 × 1024 px au minimum** (2048 × 2048 conseillé).
- L'icône est **centrée** et occupe environ 90 % du carré : la vidéo ajoute elle-même un liseré blanc, une ombre et un halo coloré.
- Aucun texte, aucun logo, aucun filigrane.
- Évitez les ombres portées et les lueurs semi-transparentes autour de l'icône : le liseré blanc les suivrait et ferait une tache.
- Gardez le même style pour toutes les icônes : 3D moderne, premium, légèrement réaliste, couleurs vives, lumière venant d'en haut à gauche.

## Fichiers attendus

| Fichier | Icône | Utilisée dans les jeux |
|---|---|---|
| `soleil.png` | ☀️ Soleil lumineux | Soleil ou pluie, Soleil sur les PO, Météo du littoral, Ambiance méditerranéenne, Journée plage |
| `soleil-nuages.png` | 🌤️ Soleil et nuages | Curiosité météo, Météo locale, Identité catalane |
| `couvert.png` | ☁️ Ciel couvert | (aucun pour l'instant) |
| `pluie.png` | 🌧️ Nuage de pluie | Soleil ou pluie |
| `averses.png` | 🌦️ Soleil, nuage et pluie | Alerte météo, Météo incertaine, Météo express, Bulletin météo |
| `orage.png` | ⛈️ Nuage d'orage | Risque d'orage |
| `eclair.png` | ⚡ Éclair seul | Risque d'orage |
| `neige.png` | ❄️ Neige (nuage et flocons) | Froid, Neige sur les Pyrénées |
| `tramontane.png` | 🌬️ Tramontane, rafales de vent | Tramontane |
| `thermometre.png` | 🌡️ Thermomètre | Chaleur, Températures surprenantes |
| `chaleur.png` | 🔥 Forte chaleur (flamme) | Chaleur |
| `visage-froid.png` | 🥶 Visage gelé | Froid |
| `parapluie.png` | ☔ Parapluie | Parapluie ou lunettes |
| `lunettes.png` | 🕶️ Lunettes de soleil | Parapluie ou lunettes |
| `alerte.png` | ⚠️ Panneau d'alerte | Attirer l'attention |
| `gyrophare.png` | 🚨 Gyrophare | Alerte météo |
| `montagnes.png` | ⛰️ Montagnes des Pyrénées (Canigou) | Soleil sur les PO |
| `montagnes-neige.png` | 🏔️ Pyrénées enneigées | Neige sur les Pyrénées |
| `mer.png` | 🌊 Vague de la Méditerranée | Météo du littoral |
| `palmier.png` | 🌴 Palmier | Ambiance méditerranéenne |
| `localisation.png` | 📍 Repère de localisation | Météo locale |
| `regard.png` | 👀 Regard intrigué | Curiosité météo, Attirer l'attention |
| `question.png` | ❓ Point d'interrogation | Météo incertaine |
| `couleurs-catalanes.png` | 🟡🔴 Drapeau catalan (senyera) | Tramontane, Identité catalane |
| `loupe.png` | 🔍 Loupe | Prévisions météo |
| `globe.png` | 🌍 Globe terrestre | Prévisions météo |
| `chrono.png` | ⏱️ Chronomètre | Météo express |
| `visage-surpris.png` | 😱 Visage surpris | Températures surprenantes |
| `cloche.png` | 🔔 Cloche catalane à foulard (aussi la cloche de l’écran « Abonnez-vous ! ») | Bulletin météo |
| `chrono-soleil.png` | ⏱️ Variante « chrono soleil » | Tour du ciel |
| `cloche-rayures.png` | 🔔 Variante « cloche rayures » | Coup de théâtre |
| `cloche-meteo.png` | 🔔 Cloche, nuage et soleil (ancienne `cloche.png`) | (menus Icône du haut / du bas) |
| `cloche-doree.png` | 🔔 Cloche dorée à rayures | (menus Icône du haut / du bas) |
| `cloche-barretina.png` | 🔔 Cloche à barretina | (menus Icône du haut / du bas) |
| `cloche-beret.png` | 🔔 Cloche à béret et foulard | (menus Icône du haut / du bas) |
| `cloche-village.png` | 🔔 Cloche et village côtier | (menus Icône du haut / du bas) |
| `cloche-chateau.png` | 🔔 Cloche et château | (menus Icône du haut / du bas) |
| `visage-froid-bonnet.png` | 🥶 Variante « visage froid bonnet » | Pluie et froid |
| `visage-froid-catalan.png` | 🥶 Variante « visage froid catalan » | Village sous la neige |
| `globe-drapeau.png` | 🌍 Variante « globe drapeau » | Tour du ciel |
| `gyrophare-catalan.png` | 🚨 Variante « gyrophare catalan » | Orage catalan |
| `gyrophare-bleu.png` | 🚨 Variante « gyrophare bleu » | Urgence orage |
| `palmier-ile.png` | 🌴 Variante « palmier ile » | Journée plage |
| `orage-catalan.png` | ⛈️ Variante « orage catalan » | Orage catalan |
| `soleil-pluie-chateau.png` | 🌦️ Variante « soleil pluie chateau » | Ciel catalan |
| `visage-surpris-thermometres.png` | 😱 Variante « visage surpris thermometres » | Coup de théâtre |
| `loupe-paysage.png` | 🔍 Variante « loupe paysage » | Ciel catalan |
| `nuage-pluie-gris.png` | 🌧️ Variante « nuage pluie gris » | Pluie et froid |
| `village-neige.png` | 🏘️ Variante « village neige » | Village sous la neige |
| `eclair-penche.png` | ⚡ Variante « eclair penche » | Urgence orage |
| `ane.png` | 🫏 Âne catalan | L’âne et le calendrier |
| `ane-salut.png` | 🫏 Âne joyeux | Bonne nouvelle |
| `ane-parapluie.png` | 🫏 Âne sous le parapluie | Âne sous la pluie |
| `ane-orage.png` | 🫏 Âne sous l’orage | Âne sous l’orage |
| `ane-bulletin.png` | 🫏 Âne présentateur | Le bulletin de l’âne |
| `ane-nuages.png` | 🫏 Âne sous les nuages | Âne sous les nuages |
| `ane-brise.png` | 🫏 Âne dans la brise | Âne dans la brise |
| `ane-pluie.png` | 🫏 Âne sous l’averse | Averse surprise |
| `ane-soleil-catalan.png` | 🫏 Âne et soleil catalan | Soleil catalan |
| `ane-frisson.png` | 🫏 Âne qui grelotte | Frissons au Canigou |
| `ane-assis.png` | 🫏 Âne étonné | Pile ou face |
| `ane-soleil.png` | 🫏 Âne au soleil | Âne au soleil |
| `ane-vent.png` | 🫏 Âne dans le vent | Âne dans le vent |
| `ane-neige.png` | 🫏 Âne dans la neige | Âne frigorifié |
| `ane-chaleur.png` | 🫏 Âne qui a trop chaud | Chaleur à Perpignan |
| `ane-canicule.png` | 🥵 Tête d’âne en canicule | Coup de chaud |
| `ane-thermometres.png` | 🫏 Âne et thermomètres | Écart de températures |
| `escargot.png` | 🐌 Escargot catalan | Doucement vers le Canigou |
| `vent-catalan.png` | 🌬️ Vent catalan | Âne dans le vent |
| `barretina.png` | 🎩 Barretina envolée | Gare à la barretina, Âne dans la brise |
| `canigou.png` | 🏔️ Canigou et genêts | Doucement vers le Canigou, Frissons au Canigou |
| `castillet.png` | 🏰 Castillet | Chaleur à Perpignan |
| `vague-catalane.png` | 🌊 Vague catalane | Coup de mer, Soleil catalan |
| `glacon.png` | 🧊 Glaçon catalan | Âne frigorifié |
| `cible-soleil.png` | 🎯 Cible soleil | Coup de chaud |
| `bombe-orage.png` | 💣 Bombe orageuse | Âne sous l’orage |
| `boule-cristal.png` | 🔮 Boule de cristal | Le bulletin de l’âne |
| `cadeau-soleil.png` | 🎁 Cadeau ensoleillé | Bonne nouvelle |
| `tete-explose.png` | 🤯 Tête qui explose | Écart de températures |
| `radar.png` | 📡 Radar de pluie | Âne sous la pluie |
| `boussole.png` | 🧭 Boussole | Gare à la barretina |
| `calendrier.png` | 📅 Calendrier météo | L’âne et le calendrier, Âne sous les nuages |
| `de-meteo.png` | 🎲 Dé météo | Pile ou face, Averse surprise |
| `bouclier-orage.png` | 🛡️ Bouclier orage | Coup de mer |
| `roi-soleil.png` | 👑 Roi soleil | Âne au soleil |

Sans image, la senyera est dessinée par la vidéo (drapeau qui ondule) au lieu d'un emoji.

## Texte à donner au générateur d'images

Pour chaque icône, remplacez `[ICÔNE]` par la description de la colonne « Icône » :

> Icône météo premium 3D, moderne et légèrement réaliste : [ICÔNE]. Couleurs vives, lumineuses et contrastées, inspirées de la
> Méditerranée et du Pays catalan. Effets de profondeur et reflets subtils, lumière venant d'en haut à gauche, contours parfaitement
> nets. Icône seule, parfaitement centrée, occupant 90 % de l'image. Fond 100 % transparent, sans ombre portée au sol. Aucun texte,
> aucun logo, aucun filigrane. PNG carré 2048 × 2048 px. Même style que les autres icônes de la série.
