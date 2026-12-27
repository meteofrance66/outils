#!/bin/bash
# Production éolienne prévue (Studio Presse d’outils) : chaque matin, dès que Météo-France a publié le calcul de 0 h UTC.
cd /opt/eolien-prevu || exit 1
exec 9> verrou
flock -n 9 || exit 0
DEST=/var/www/donnees/eolien-prevu
mkdir -p "$DEST"
{
  if timeout 15m nice -n 15 /opt/meteo-monde/venv/bin/python eolien_prevu.py sortie.json && [ -s sortie.json ] && rsync -a --delay-updates sortie.json "$DEST/index.json"; then
    echo "$(date -u +%FT%TZ) eolien-prevu ok"
  else
    echo "$(date -u +%FT%TZ) eolien-prevu en échec"
  fi
} >> maj.log 2>&1
