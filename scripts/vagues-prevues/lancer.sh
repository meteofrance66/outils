#!/bin/bash
# Vagues prévues de Cerbère au Grau-du-Roi (Studio Presse d’outils) : chaque matin, dès que Météo-France a publié le calcul de 0 h UTC.
cd /opt/vagues-prevues || exit 1
exec 9> verrou
flock -n 9 || exit 0
DEST=/var/www/donnees/vagues-prevues
mkdir -p "$DEST"
{
  if timeout 15m nice -n 15 /opt/sst/venv/bin/python vagues_prevues.py sortie.json && [ -s sortie.json ] && rsync -a --delay-updates sortie.json "$DEST/index.json"; then
    echo "$(date -u +%FT%TZ) vagues-prevues ok"
  else
    echo "$(date -u +%FT%TZ) vagues-prevues en échec"
  fi
} >> maj.log 2>&1
