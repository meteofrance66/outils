#!/bin/bash
# Rafales officielles heure par heure (cartes et classements d'outils), chaque matin après la publication de Météo-France.
cd /opt/rafales-officielles || exit 1
exec 9> verrou
flock -n 9 || exit 0
mkdir -p /var/www/donnees/rafales-officielles
if timeout 40m python3 rafales.py /var/www/donnees/rafales-officielles/index.json >> maj.log 2>&1; then R=ok; else R='en échec'; fi
echo "$(date -u +%FT%TZ) rafales-officielles $R" >> maj.log
