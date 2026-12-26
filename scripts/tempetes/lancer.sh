#!/bin/bash
# Plus fortes rafales de chaque station depuis 1950 (Studio Presse), chaque matin après la publication de Météo-France.
cd /opt/tempetes || exit 1
exec 9> verrou
flock -n 9 || exit 0
DEST=/var/www/donnees/tempetes
mkdir -p "$DEST"
{
  if timeout 90m nice -n 15 python3 tempetes.py donnees sortie.json && [ -s sortie.json ] && rsync -a --delay-updates sortie.json "$DEST/index.json"; then
    echo "$(date -u +%FT%TZ) tempetes ok"
  else
    echo "$(date -u +%FT%TZ) tempetes en échec"
  fi
} >> maj.log 2>&1
