# Épisodes repérés de la Rétrospective

Toutes les vagues de froid et les neiges marquantes de France et des Pyrénées-Orientales depuis 1959, repérées dans la grille SIM2
de Météo-France (données servies par data.alertes-meteo.com), puis écrites dans `src/data/retro-episodes.json`.

1. `temperatures.py` : température moyenne de chaque jour de novembre à mars (France entière, et carrés du 66), d'après `cumuls-sim2/t/MM-JJ.bin.gz`
   (sommes depuis le 1er janvier, en dixièmes de degré) et `cumuls-sim2/grille.json`, téléchargés dans `t/`.
2. `neige.py` : surface enneigée de la France (index de `neige-sim2-v2`) et nombre de carrés du 66 enneigés, d'après `neige-sim2-v2/neige-AAAA.bin.gz` dans `n/`.
3. `liste.py SORTIE.json` : épisodes, sans ceux qui recouvrent un épisode écrit à la main (`existants.json`).

Critères :
- France, froid : jours à 0°C ou moins de moyenne (trous de 1 jour admis), au moins 5 jours, un jour à −4,5°C ou moins.
- France, neige : jours à 150 000 km² enneigés ou plus, avec un jour à 300 000 km² ou plus ; l'épisode commence la veille (la chute).
- 66, froid : moyenne des carrés du 66 à 0°C ou moins, au moins 4 jours, un jour à −4,5°C ou moins.
- 66, neige : au moins 60 des 85 carrés enneigés, avec un jour à 75 ou plus (la neige descend en plaine) ; l'épisode commence la veille.
