#!/bin/bash
# Neige en France (SIM2) : mise à jour de nuit sur VPS3.1, servie par https://data.alertes-meteo.com/neige-sim2-v2/
# crontab : 40 5 * * * /opt/neige-sim2/lancer.sh
# Recalcule l'année en cours, et la précédente en janvier et février (Météo-France complète ses fichiers après coup).
cd /opt/neige-sim2 || exit 1
exec 9>/tmp/neige-sim2.lock; flock -n 9 || exit 0
A=$(date +%Y)
ANNEES="$A"
[ "$(date +%-m)" -le 2 ] && ANNEES="$((A - 1)) $A"
{
  echo "$(date -u +%FT%TZ) début $ANNEES"
  # Un reste de téléchargement de la veille ne doit pas être repris : le fichier a changé entre-temps.
  rm -f cache/*.part
  if timeout 5h python3 preparer.py /var/www/donnees/neige-sim2-v2 $ANNEES; then
    echo "$(date -u +%FT%TZ) neige-sim2 ok"
  else
    echo "$(date -u +%FT%TZ) neige-sim2 en échec"
  fi
} >> maj.log 2>&1
