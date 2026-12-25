#!/bin/bash
# Chaque nuit : niveau des nappes (nappes.py), publié sur data.alertes-meteo.com/nappes. Les niveaux d'abord, index.json ensuite.
cd /opt/nappes || exit 1
exec 9> verrou && flock -n 9 || exit 0
DEST=/var/www/donnees/nappes
{
  if timeout 2h nice -n 19 python3 nappes.py donnees sortie && [ -s sortie/niveaux.bin.gz ] && [ -s sortie/index.json ] && mkdir -p $DEST \
    && rsync -a --delay-updates sortie/niveaux.bin.gz $DEST/ && rsync -a --delay-updates sortie/index.json $DEST/; then
    echo "$(date -u +%FT%TZ) nappes ok"
  else
    echo "$(date -u +%FT%TZ) nappes en échec"
  fi
} >> maj.log 2>&1
