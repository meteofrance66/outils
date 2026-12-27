#!/bin/bash
# Idées de posts (Studio réseaux sociaux) : « monde » toutes les heures, « veille » toutes les trois heures.
cd /opt/idees-posts || exit 1
quoi=$1
case "$quoi" in monde|veille) ;; *) exit 1 ;; esac
exec 9> "verrou-$quoi"
flock -n 9 || exit 0
DEST=/var/www/donnees/idees-posts
mkdir -p "$DEST"
{
  if timeout 8m nice -n 15 python3 "$quoi.py" "sortie-$quoi.json" && [ -s "sortie-$quoi.json" ] && rsync -a --delay-updates "sortie-$quoi.json" "$DEST/$quoi.json"; then
    echo "$(date -u +%FT%TZ) idees-posts-$quoi ok"
  else
    echo "$(date -u +%FT%TZ) idees-posts-$quoi raté, nouvel essai au prochain passage"
  fi
} >> maj.log 2>&1
