# Pluies extrêmes des Pyrénées-Orientales

Relevé des cartes Météo-France « Cumuls pluviométriques » (pluiesextremes.meteo.fr, fichiers `*_zoom_dep66.pdf`) vers
`src/data/pluies-extremes-66.json`, lu par la Rétrospective (`src/lib/carte-meteo/retro-archives.ts`).

Dans un dossier de travail (les scripts lisent et écrivent dans le dossier courant) :

1. `python lire.py <dossier des PDF> mots.json` : mots et positions de chaque carte (PyMuPDF) ;
2. télécharger `stations.json.gz` (https://data.alertes-meteo.com/climato/data/stations.json.gz) ;
3. `python produire.py` : chaque valeur avec le nom écrit au-dessus, placée en latitude et longitude (position sur la carte
   ajustée sur les stations reconnues), et les pluies jour par jour des stations → `episodes.json` ;
4. `python final.py <chemin de pluies-extremes-66.json>` : noms affichés, Aïguat jour par jour (cartes de chaque jour),
   points hors du département → le fichier du site.

Un nom inconnu arrête `final.py` : l'ajouter à la table `NOMS`.
