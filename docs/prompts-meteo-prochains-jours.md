# Prompts « Météo des prochains jours » : images, animations, musique

À copier dans ChatGPT (images), Midjourney, Gemini, Ideogram, Firefly, Sora, Veo, Runway, Kling, Suno ou Udio.

Conseil de base : les générateurs d'images se trompent souvent sur les chiffres et les accents. Le plus sûr est de leur demander **le fond et le décor seulement**, sans texte, puis de poser les sept jours avec l'outil du site. La section 3 donne quand même un prompt d'affiche complète, à relire chiffre par chiffre avant de publier.

Midjourney comprend mieux l'anglais : une version anglaise courte suit chaque prompt de décor.

---

## 1. Les formats

| Réseau | Taille | Proportion | Mot-clé Midjourney |
|---|---|---|---|
| Facebook (lien, publication) | 1200×630 | 1,91:1 | `--ar 191:100` |
| Instagram carré | 1080×1080 | 1:1 | `--ar 1:1` |
| Instagram / Facebook portrait | 1080×1350 | 4:5 | `--ar 4:5` |
| TikTok, Reels, Stories, Shorts | 1080×1920 | 9:16 | `--ar 9:16` |
| TV, YouTube, presse en ligne | 1920×1080 | 16:9 | `--ar 16:9` |

Ajoutez toujours à la fin du prompt la phrase de zone libre du format :

- **Paysage (1200×630, 1920×1080)** : « Garder vide et sombre un grand rectangle central (80 % de la largeur, du tiers haut jusqu'au bas moins 10 %) et le coin haut gauche pour le titre ; décor seulement sur les bords, le coin haut droit et la bande du bas. »
- **Carré et 4:5** : « Garder vide le centre (85 % de la largeur, de 20 % à 90 % de la hauteur) et le haut gauche pour le titre ; décor en haut à droite et en bas. »
- **Vertical 9:16** : « Garder vide la colonne centrale (de 18 % à 88 % de la hauteur) et le haut pour le titre ; décor surtout dans les 12 % du bas et sur les bords. Penser aux zones masquées par l'interface TikTok à droite et en bas. »

---

## 2. Prompts de fond (sans texte), par thème

Modèle commun, à compléter avec la ligne du thème et la phrase de zone libre :

> Fond d'affiche météo pour les réseaux sociaux, illustration vectorielle propre et lumineuse, style flat design soigné avec dégradés doux, qualité professionnelle, [THÈME]. Aucun texte, aucune lettre, aucun chiffre, aucun logo. [ZONE LIBRE]. Format [TAILLE].

| Thème | [THÈME] à insérer | Anglais court (Midjourney) |
|---|---|---|
| Professionnel sobre | fond bleu nuit uni dégradé vers le bleu moyen, très sobre, institutionnel, aucune décoration | `minimal navy blue gradient background, institutional, clean` |
| Nuit étoilée | ciel nocturne bleu profond, croissant de lune avec halo en haut à droite, étoiles fines, une étoile filante | `deep blue night sky, crescent moon with glow top right, fine stars, shooting star` |
| Noël | bleu nuit vers or, guirlande lumineuse multicolore en haut, boules rouge, or et vert suspendues en haut à droite, sapins enneigés et collines blanches en bas, flocons | `christmas navy to gold gradient, string lights, baubles top right, snowy fir trees at bottom, snowflakes` |
| Nouvel An | violet nuit vers noir, feux d'artifice or, rose et bleu, confettis dorés, paillettes | `new year night purple, gold pink blue fireworks, golden confetti, sparkles` |
| Saint-Valentin | bordeaux vers rose, deux grands cœurs entrelacés en haut à droite, petits cœurs dispersés sur les bords | `valentine burgundy to pink gradient, two big hearts top right, small hearts on edges` |
| Pâques | vert menthe vers jaune pâle, trois œufs décorés (zigzags, pois) en haut à droite, herbe et petites fleurs en bas | `easter mint green, three decorated eggs top right, grass and small flowers at bottom` |
| 14 Juillet | bleu nuit, guirlande de fanions bleu blanc rouge en haut, feux d'artifice bleu blanc rouge, petit drapeau français qui flotte en bas à droite | `french national day night, tricolor bunting, blue white red fireworks, small waving french flag` |
| Fête de la musique | violet vers rose, portée musicale ondulée, notes de musique blanches, jaunes et bleu clair | `purple to pink, wavy music staff, colorful music notes` |
| Halloween | violet sombre vers noir, pleine lune jaune pâle, chauves-souris, toile d'araignée dans le coin haut droit, citrouilles sculptées lumineuses en bas | `halloween dark purple, full moon, bats, spider web top right corner, glowing carved pumpkins at bottom` |
| Hiver | bleu glacier vers blanc, paysage de collines enneigées en bas, gros cristaux de glace en haut à droite, flocons | `winter icy blue, snowy hills at bottom, ice crystals top right, snowflakes` |
| Printemps | vert tendre vers rose pâle, frise de fleurs en bas, papillons orange et bleus en haut à droite | `spring green to soft pink, row of flowers at bottom, butterflies top right` |
| Été | bleu ciel vers sable, soleil rayonnant en haut à droite, mer, plage et parasol rouge en bas | `summer sky blue, radiant sun top right, sea beach and red umbrella at bottom` |
| Automne | brun vers orange doré, feuilles mortes rousses dispersées sur les bords | `autumn brown to golden orange, scattered red and gold leaves on edges` |
| Pays catalan | bleu Méditerranée, liseré Sang et Or (rayures rouges et jaunes) en haut, silhouette du Canigou enneigé et mer en bas, barque catalane à voile latine | `mediterranean blue, thin red and yellow catalan stripes on top, snowy Canigou mountain silhouette and sea at bottom, catalan latin-sail boat` |
| Sang et Or | rouge catalan profond vers or, drapeau catalan (neuf bandes jaunes et rouges) qui flotte en haut à droite, Canigou en silhouette bordeaux liserée d'or en bas, petites étoiles dorées | `deep catalan red to gold gradient, waving catalan flag top right, burgundy Canigou silhouette with gold outline, golden stars` |
| Feux de la Saint-Jean | nuit bleue avec lueur orange en bas, feux de joie, braises qui montent, Canigou en silhouette, drapeau catalan | `midsummer night, orange glow at bottom, bonfires, rising embers, Canigou silhouette, catalan flag` |
| Vendanges | bordeaux vers or, grappes de raisin violet et feuilles de vigne en haut à droite, coteaux de vignes en bas | `wine harvest burgundy to gold, purple grapes and vine leaves top right, vineyard hills at bottom` |
| Foot | ambiance stade de nuit aux couleurs [COULEUR 1] et [COULEUR 2], projecteurs avec faisceaux, écharpe de supporter rayée [COULEUR 1]/[COULEUR 2], pelouse rayée verte avec lignes blanches en bas, ballon, confettis aux couleurs du club. Sans écusson ni nom de club | `night football stadium in [color1] and [color2], floodlights, striped supporter scarf, striped green pitch at bottom, football, no crest, no club name` |
| Rugby | même ambiance aux couleurs [COULEUR 1] et [COULEUR 2], poteaux en H avec protections aux couleurs du club, ballon ovale, pelouse en bas. Sans écusson | `rugby night stadium in [color1] and [color2], H-shaped goal posts with padded bases, rugby ball, pitch at bottom, no crest` |
| Orage | ciel noir bleuté, gros nuages sombres et éclairs jaunes en haut à droite, pluie oblique | `stormy dark sky, heavy dark clouds and yellow lightning top right, slanted rain` |
| Canicule | rouge brique vers orange brûlant, grand soleil avec halo, thermomètre rouge, ondes de chaleur | `heatwave brick red to burning orange, huge glowing sun, red thermometer, heat shimmer lines` |
| Montagne et ski | bleu ciel d'hiver, chaîne de sommets enneigés et sapins en bas, soleil pâle, flocons | `winter mountain sky, snowy peaks and fir trees at bottom, pale sun, snowflakes` |
| Méditerranée | bleu marine vers turquoise, soleil, voiliers, mouettes, vagues avec écume en bas | `navy to turquoise, sun, sailboats, seagulls, waves with foam at bottom` |

Couleurs de club prêtes à l'emploi (codes à coller dans le prompt) : Sang et Or `#c8102e` / `#f2c14e` ; bleu et blanc `#1d4ed8` / `#ffffff` ; rouge et noir `#c8102e` / `#141414` ; vert et blanc `#0f8a3c` / `#ffffff` ; ciel et blanc `#4fb3ea` / `#ffffff` ; violet et blanc `#5b2a86` / `#ffffff` ; marine et or `#0b2a5b` / `#e2b33c` ; jaune et bleu `#ffd200` / `#0b3c8c` ; orange et noir `#f47b20` / `#141414`.

---

## 3. Affiche complète avec les prévisions (ChatGPT images, Ideogram)

À n'utiliser qu'avec un générateur qui écrit bien le texte. Relisez chaque valeur : une température fausse publiée est le pire cas.

> Crée une affiche météo en français, format [TAILLE], thème [THÈME].
> En haut à gauche, titre en majuscules, police sans empattement très grasse, blanc avec ombre légère : « MÉTÉO DES PROCHAINS JOURS ».
> Dessous, en plus petit : « Du [DATE DÉBUT] au [DATE FIN] ».
> Dessous, une pastille arrondie [COULEUR ACCENT] avec une épingle 📍 et le texte « [VILLE] ».
> Au centre, sept cartes verticales identiques en verre dépoli sombre, bord blanc fin, coins arrondis, alignées de gauche à droite (pour le format 9:16 : sept bandes horizontales empilées). Dans chaque carte, de haut en bas : le jour abrégé en gras (LUN., MAR.…), la date (« 22 déc. »), un pictogramme météo coloré, la température maximale en rouge corail `#ff5a4f` en gros chiffres étroits, la minimale en bleu clair `#7cc7ff` dessous, puis une flèche blanche pour la direction du vent et la rafale en km/h.
> Valeurs exactes, à recopier sans rien changer :
> - [JOUR 1] [DATE] : [PICTO], maxi [X]°, mini [Y]°, rafales [Z] km/h, vent de [DIRECTION]
> - … (une ligne par jour, sept lignes)
> En bas, pastille sombre semi-transparente : « Prévisions [MODÈLES] · www.alertes-meteo.com ».
> Le décor ne touche jamais les cartes ni le titre. Pas d'autre texte. Orthographe française exacte, accents compris.

Écrire « °C » collé au chiffre quand l'unité est complète : 18°C, jamais 18 °C.

---

## 4. Prompts d'animation

Trois façons de faire l'animation de votre côté. Les chiffres restent justes seulement avec la A et la C : un générateur vidéo qui écrit lui-même les températures (B) en invente ou en déforme souvent.

### A. Animer l'affiche exportée du site (image vers vidéo)

Exportez l'affiche en JPEG ou PNG au bon format, puis donnez-la comme image de départ à Runway (Gen-4), Kling, Veo, Sora, Luma Dream Machine ou Pika.

Prompt de base :

> Anime cette image sans changer sa composition. Caméra fixe, aucun zoom, aucun recadrage. Le texte, les chiffres, les pictogrammes et les sept cartes des jours restent parfaitement immobiles et nets, sans aucune déformation. Seul le décor autour bouge : [MOUVEMENT DU THÈME]. Devant l'image, [EFFET] passe doucement. Durée [5 ou 10] secondes, mouvement lent, boucle propre, rendu net, format [9:16 / 16:9 / 1:1 / 4:5].

Si l'outil déforme quand même les chiffres, animez une copie de l'affiche sans données (décochez Températures, Pictos, Rafales et Direction du vent avant l'export), puis posez l'affiche complète par-dessus dans CapCut avec un masque sur la zone des jours.

| Thème | [MOUVEMENT DU THÈME] | [EFFET] |
|---|---|---|
| Professionnel sobre | le dégradé du fond respire très légèrement | rien, ou une brume très légère |
| Nuit étoilée | les étoiles scintillent, le halo de la lune pulse doucement, une étoile filante traverse le coin haut droit | des paillettes argentées |
| Noël | les ampoules de la guirlande s'allument tour à tour, les boules se balancent sur leur fil, les sapins frémissent | une neige fine et lente |
| Nouvel An | les feux d'artifice éclatent l'un après l'autre en haut à droite | des confettis dorés |
| Saint-Valentin | les grands cœurs battent doucement | des petits cœurs qui montent |
| Pâques | les œufs se dandinent, l'herbe ondule | des pétales roses |
| 14 Juillet | les fanions flottent, les feux d'artifice bleu blanc rouge éclatent | des confettis tricolores |
| Fête de la musique | la portée ondule comme une vague, les notes sautillent | des notes de musique qui flottent |
| Halloween | les chauves-souris battent des ailes et traversent la lune, les citrouilles vacillent comme une bougie, l'araignée descend de sa toile | des feuilles mortes et une brume au sol |
| Hiver | les cristaux de glace tournent lentement et brillent | une neige abondante |
| Printemps | les papillons battent des ailes, les fleurs oscillent | des pétales |
| Été | le soleil tourne lentement, la mer scintille, le parasol bouge au vent | des reflets de soleil |
| Automne | les arbres frissonnent dans le vent | des feuilles rousses qui tournoient |
| Pays catalan | la barque catalane tangue, la mer ondule, la Tramontane souffle en traits blancs | une brise avec quelques paillettes |
| Sang et Or | le drapeau catalan claque au vent, les étoiles dorées scintillent | des confettis rouges et or |
| Feux de la Saint-Jean | les flammes des feux de joie dansent, la senyera flotte | des braises orange qui montent |
| Vendanges | les feuilles de vigne frémissent, les grappes se balancent | des feuilles de vigne qui tombent |
| Foot | les faisceaux des projecteurs balaient le ciel, l'écharpe ondule, le ballon roule doucement sur la pelouse | des confettis aux couleurs du club |
| Rugby | l'écharpe ondule, le ballon ovale tourne sur lui-même près des poteaux | des confettis aux couleurs du club |
| Orage | les nuages noirs roulent, un éclair frappe toutes les trois secondes et illumine l'image | une pluie oblique serrée |
| Canicule | l'air tremble de chaleur, le soleil pulse, le mercure du thermomètre monte | des reflets de chaleur dorés |
| Montagne et ski | des nuages passent sur les sommets, le soleil brille sur la neige | une neige légère |
| Méditerranée | les vagues avancent, les voiliers tanguent, les mouettes passent | des bulles et des reflets |

### B. Animation complète générée de A à Z (texte vers vidéo)

Pour Veo 3, Sora ou Kling. À réserver aux vidéos d'ambiance : relisez chaque valeur et refaites la génération si un seul chiffre est faux.

> Vidéo météo animée pour les réseaux sociaux, format [9:16 / 16:9 / 1:1 / 4:5], [DURÉE] secondes, style motion design propre et moderne, en français. Thème : [THÈME, repris du tableau de la section 2].
> 0 à 1 s : le décor apparaît en fondu ; le titre « MÉTÉO DES PROCHAINS JOURS » glisse depuis la gauche, en majuscules blanches très grasses ; sous le titre, « Du [DATE DÉBUT] au [DATE FIN] » puis une pastille « 📍 [VILLE] ».
> 1 à 5 s : sept cartes en verre dépoli sombre arrivent une par une depuis le bas, de gauche à droite (de haut en bas en 9:16), avec un léger rebond. Chaque carte affiche le jour, la date, un pictogramme météo animé (soleil qui tourne, nuage qui passe, pluie qui tombe), la maximale en rouge corail et la minimale en bleu clair, puis la rafale en km/h avec une flèche de vent qui pivote vers sa direction.
> Valeurs exactes, à ne pas modifier :
> - [JOUR] [DATE] : [TEMPS], maxi [X]°, mini [Y]°, rafales [Z] km/h, vent de [DIRECTION]
> - (sept lignes)
> 5 s à la fin : l'affiche reste complète ; [EFFET] passe devant l'écran sans cacher les chiffres ; [MOUVEMENT DU THÈME].
> Dernière seconde : fondu, « www.alertes-meteo.com » en bas.
> Aucune autre inscription, caméra fixe, typographie nette, orthographe française exacte.

### C. Faire coder l'animation par une IA (ChatGPT, Claude, Gemini)

Les chiffres restent exacts parce que c'est du code. Collez ce prompt, puis ouvrez le fichier HTML obtenu dans Chrome ou Edge.

> Écris un seul fichier HTML autonome (HTML, CSS et JavaScript, sans bibliothèque externe) qui anime une affiche « Météo des prochains jours » sur un canevas.
> Formats au choix par des boutons : 1200×630, 1080×1080, 1080×1350, 1080×1920, 1920×1080. En 1080×1920, les sept jours sont des lignes empilées ; ailleurs, des colonnes.
> Données (à mettre en tête du script, faciles à modifier) : ville « [VILLE] », titre « Météo des prochains jours », dates « Du [DATE DÉBUT] au [DATE FIN] », et sept jours avec : jour abrégé, date, temps (soleil, éclaircies, nuageux, pluie, orage, neige), maxi, mini, rafale en km/h, direction du vent en degrés.
> Thème : [THÈME] ; fond en dégradé [COULEURS], décor dessiné en vecteurs (pas d'image externe) seulement autour des cartes, jamais dessus.
> Animation : le titre glisse depuis la gauche en 0,6 s ; les sept cartes en verre dépoli arrivent une par une toutes les 0,6 s avec un léger rebond ; pictogrammes dessinés et animés ; maximale en `#ff5a4f`, minimale en `#7cc7ff`, chiffres en police étroite et grasse ; flèche de vent orientée.
> Devant l'écran, effets cumulables par cases à cocher : neige, pluie, orage avec éclairs, feuilles, pétales, confettis, cœurs, paillettes, braises, brume. Curseur de quantité.
> Bouton « Choisir une musique » (fichier du disque), et bouton « Enregistrer la vidéo » qui capture le canevas et la musique avec MediaRecorder pendant [DURÉE] secondes et télécharge le fichier (MP4 si le navigateur le permet, sinon WebM).
> Pied de l'affiche : « Prévisions [MODÈLES] · www.alertes-meteo.com ». Textes en français, « °C » collé au chiffre.

Pour un autre logiciel, remplacez la première phrase par « Écris un script After Effects (ExtendScript) » ou « Donne-moi les étapes détaillées dans CapCut », en gardant le reste.

### D. Effets seuls à poser devant l'écran (fond noir)

Pour CapCut, Premiere ou DaVinci, en mode de fusion « Écran » :

> Effet visuel sur fond noir pur `#000000`, boucle parfaite de 10 secondes, format [FORMAT], caméra fixe : [ÉLÉMENT]. Rien d'autre à l'image.

[ÉLÉMENT] : « flocons blancs de tailles variées qui tombent lentement en se balançant », « pluie fine et oblique en traits blancs semi-transparents », « pluie serrée et deux éclairs blancs qui illuminent brièvement l'image », « feuilles d'automne rousses qui tombent en tournoyant », « pétales roses et blancs dans une brise », « confettis [COULEURS] qui tournent en tombant », « petits cœurs roses qui montent », « paillettes dorées qui scintillent », « braises orange qui montent en vacillant », « nappes de brume blanche qui glissent ».

### Montage conseillé (15 à 30 s)

0 à 1 s, le titre ; 1 à 5 s, les jours un par un ; ensuite l'affiche complète avec les effets et la musique ; dernière seconde, fondu et logo. Sur TikTok et Reels, rien d'important dans les 15 % du bas ni sur la bande de droite.

---

## 5. Musique (Suno, Udio, Stable Audio)

Modèle :

> Morceau instrumental de [DURÉE] secondes pour une vidéo météo sur les réseaux sociaux, [STYLE], tempo [BPM] BPM, intro courte de 1 seconde, énergie constante, fin propre qui peut boucler. Pas de voix, pas de paroles.

| Thème | [STYLE] | BPM |
|---|---|---|
| Professionnel, Nuit | électro ambiante douce, nappes de synthé, piano léger, ton de journal télévisé | 90 |
| Noël | clochettes, cordes pizzicato, célesta, ambiance chaleureuse et festive | 110 |
| Nouvel An | électro pop festive, montée progressive, percussions claires | 124 |
| Saint-Valentin | piano et cordes romantiques, guitare acoustique | 80 |
| Pâques, Printemps | ukulélé, flûte, glockenspiel, ambiance légère et ensoleillée | 115 |
| 14 Juillet | fanfare orchestrale entraînante, cuivres, caisse claire | 112 |
| Fête de la musique | funk groovy, basse ronde, cuivres | 105 |
| Halloween | thème mystérieux, clavecin, cordes graves, effets légers et un peu drôles | 95 |
| Été, Méditerranée | tropical house, guitare acoustique, ambiance plage | 108 |
| Automne, Vendanges | folk acoustique chaleureux, guitare, violoncelle | 92 |
| Hiver, Montagne | ambient cristallin, pads glacés, cloches lointaines | 85 |
| Pays catalan, Sang et Or, Saint-Jean | rythme méditerranéen inspiré de la sardane, tenora et flabiol, percussions, ambiance fière et festive | 118 |
| Foot, Rugby | hymne de stade épique, tambours, cuivres, chœurs sans paroles type « oh oh oh » | 128 |
| Orage | cinématique tendue, percussions graves, nappes sombres | 100 |
| Canicule | électro chaude et lente, basses rondes, sensation de chaleur | 96 |

Avant de publier, vérifiez la licence du générateur : certaines formules gratuites interdisent l'usage commercial, et Facebook comme TikTok peuvent couper le son d'un morceau qu'ils reconnaissent comme protégé.

---

## 6. Dans l'outil du site

Actu → Prévisions → « Météo de la semaine (7 jours) » :
- **Modèle** : les meilleurs modèles selon le jour, la moyenne de tous les modèles, ou chaque modèle séparément (AROME, Harmonie, ARPEGE, ICON, UKMO, WRF, CEP, GFS, AIFS…). Un modèle qui s'arrête avant le 7e jour est complété par le CEP, et l'affiche cite les modèles utilisés.
- **Thème** : 23 thèmes rangés en six familles ; Foot et Rugby prennent les couleurs du club (dix jeux de couleurs, ou deux couleurs sur mesure).
- **Formats** : Facebook 1200×630, Instagram 1080×1080, Instagram portrait 1080×1350, TikTok / Reels 1080×1920, TV / YouTube 1920×1080.
- **Vidéo animée** : le titre glisse depuis la gauche, puis les jours arrivent un par un avec un léger rebond (ils montent du bas, ou arrivent de la droite en portrait et en story). Ensuite, l'affiche complète reste le temps choisi. Les décorations du thème bougent pendant toute la vidéo (et dans l'aperçu animé) : soleil qui tourne, drapeaux et écharpe qui ondulent, bateaux qui tanguent, vagues qui avancent, boules de Noël et fanions qui se balancent, étoiles et guirlandes qui scintillent, ballon qui rebondit, éclairs qui jaillissent, cœurs qui battent. Sur les images JPEG, PNG et WEBP, elles restent fixes. Réglages : ce qui passe devant l'écran (15 effets cumulables, dont le vent et les feux d'artifice), la quantité, la durée de la fin, le fondu au noir final, l'aperçu animé et la musique de votre ordinateur. Puis « Créer la vidéo MP4 » au format choisi.
