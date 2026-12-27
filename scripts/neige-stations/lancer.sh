#!/bin/bash
# Neige des stations de ski (Studio Presse d’outils) : chaque matin, dès que Météo-France a publié les relevés de la veille.
cd /opt/neige-stations || exit 1
exec 9> verrou
flock -n 9 || exit 0
DEST=/var/www/donnees/neige-stations
mkdir -p "$DEST"
{
  if timeout 15m nice -n 15 python3 neige_stations.py sortie.json && [ -s sortie.json ] && rsync -a --delay-updates sortie.json "$DEST/index.json"; then
    echo "$(date -u +%FT%TZ) neige-stations ok"
  else
    echo "$(date -u +%FT%TZ) neige-stations en échec"
  fi
} >> maj.log 2>&1
