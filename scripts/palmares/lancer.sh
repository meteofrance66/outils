#!/bin/bash
# Palmarès des températures par mois (Actu, Studio Presse) : chaque matin les deux derniers ans ; les archives une fois par an, le 20 janvier.
cd /opt/palmares || exit 1
exec 9> verrou
flock -n 9 || exit 0
D=/var/www/donnees/palmares
if [ ! -s $D/archives.json ] || [ "$(date -u +%m%d)" = 0120 ]; then timeout 90m python3 palmares.py $D archives >> maj.log 2>&1; fi
if timeout 40m python3 palmares.py $D >> maj.log 2>&1; then R=ok; else R='en échec'; fi
echo "$(date -u +%FT%TZ) palmares $R" >> maj.log
