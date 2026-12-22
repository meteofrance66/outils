#!/bin/bash
# Vagues de chaleur et de froid (SIM2) : mise à jour de nuit sur VPS3.1, servie par https://data.alertes-meteo.com/vagues-sim2/
# crontab (Europe/Paris) : 55 5 * * * /opt/vagues-sim2/lancer.sh
# Refait l'année en cours (et la précédente en janvier et février), puis les vagues de toutes les mailles. Rien n'est remplacé en cas d'échec.
cd /opt/vagues-sim2 || exit 1
exec 9>/tmp/vagues-sim2.lock; flock -n 9 || exit 0
CIBLE=/var/www/donnees/vagues-sim2
A=$(date +%Y)
ANNEES="$A"
[ "$(date +%-m)" -le 2 ] && ANNEES="$((A - 1)) $A"
{
  echo "$(date -u +%FT%TZ) début $ANNEES"
  if timeout 4h nice -n 19 python3 extraire.py temp grille.json $ANNEES \
    && timeout 1h nice -n 19 python3 calculer.py temp grille.json sortie \
    && [ "$(ls sortie/m/*.json | wc -l)" = 9892 ] && [ -s sortie/index.json ] \
    && rsync -a --delay-updates sortie/m/ $CIBLE/m/ \
    && rsync -a --delay-updates sortie/grille.json sortie/index.json $CIBLE/; then
    echo "$(date -u +%FT%TZ) vagues-sim2 ok"
  else
    echo "$(date -u +%FT%TZ) vagues-sim2 en échec"
  fi
} >> maj.log 2>&1
