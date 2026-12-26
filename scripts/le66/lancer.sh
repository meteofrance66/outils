#!/bin/bash
# Historique des stations du 66 (« Le 66 en chiffres »), chaque matin après la publication de Météo-France, publié sur data.alertes-meteo.com/le-66.
cd /opt/le66 || exit 1
exec 9> verrou
flock -n 9 || exit 0
mkdir -p /var/www/donnees/le-66
if timeout 15m python3 le66.py donnees /var/www/donnees/le-66/index.json >> maj.log 2>&1; then R=ok; else R='en échec'; fi
echo "$(date -u +%FT%TZ) le-66 $R" >> maj.log
