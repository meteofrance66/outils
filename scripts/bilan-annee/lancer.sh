#!/bin/bash
# Extrêmes de l’année de chaque station (Studio Presse), chaque matin après la publication de Météo-France.
cd /opt/bilan-annee || exit 1
exec 9> verrou
flock -n 9 || exit 0
DEST=/var/www/donnees/bilan-annee
mkdir -p "$DEST"
{
  if timeout 20m nice -n 15 python3 bilan_annee.py sortie.json && [ -s sortie.json ] && rsync -a --delay-updates sortie.json "$DEST/index.json"; then
    echo "$(date -u +%FT%TZ) bilan-annee ok"
  else
    echo "$(date -u +%FT%TZ) bilan-annee en échec"
  fi
} >> maj.log 2>&1
