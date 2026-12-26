#!/bin/bash
# Dernière neige au sol de chaque station (Studio Presse), chaque matin après la publication de Météo-France.
cd /opt/derniere-neige || exit 1
exec 9> verrou
flock -n 9 || exit 0
DEST=/var/www/donnees/derniere-neige
mkdir -p "$DEST"
{
  if timeout 30m nice -n 15 python3 derniere-neige.py donnees sortie.json && [ -s sortie.json ] && rsync -a --delay-updates sortie.json "$DEST/index.json"; then
    echo "$(date -u +%FT%TZ) derniere-neige ok"
  else
    echo "$(date -u +%FT%TZ) derniere-neige en échec"
  fi
} >> maj.log 2>&1
