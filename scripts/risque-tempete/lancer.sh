#!/bin/bash
# Risque de tempête sur 3, 5, 7 et 10 jours (Studio Presse), d'après l'ensemble du CEP : calculs de 0 h et 12 h UTC.
cd /opt/risque-tempete || exit 1
exec 9> verrou
flock -n 9 || exit 0
DEST=/var/www/donnees/risque-tempete
mkdir -p "$DEST"
{
  if timeout 50m nice -n 15 /opt/gefs-occitanie/venv/bin/python risque.py sortie.json && [ -s sortie.json ] && rsync -a --delay-updates sortie.json "$DEST/index.json"; then
    echo "$(date -u +%FT%TZ) risque-tempete ok"
  else
    echo "$(date -u +%FT%TZ) risque-tempete en échec"
  fi
} >> maj.log 2>&1
