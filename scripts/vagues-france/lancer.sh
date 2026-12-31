#!/bin/bash
# Vagues prévues autour de la France (animation des vagues d'outils) : MFWAM de Météo-France, dès qu'une nouvelle prévision complète est publiée.
# Python avec eccodes et numpy : celui d'arome-pi.
cd /opt/vagues-france || exit 1
exec 9> verrou
flock -n 9 || exit 0
DEST=/var/www/donnees/vagues-france
{
  if timeout 15m nice -n 15 /opt/arome-pi/venv/bin/python vagues_france.py "$DEST"; then
    echo "$(date -u +%FT%TZ) vagues-france ok"
  else
    echo "$(date -u +%FT%TZ) vagues-france en échec"
  fi
} >> maj.log 2>&1
