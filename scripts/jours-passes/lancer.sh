#!/bin/bash
# Chaque nuit, après climato-data : relevés quotidiens rangés par mois (jours-passes.py), publiés sur data.alertes-meteo.com/jours-passes.
# « tout » : reprend toutes les années (une dizaine de minutes) au lieu de l'année en cours et de la précédente.
cd /opt/jours-passes || exit 1
exec 9> verrou && flock -n 9 || exit 0
DEST=/var/www/donnees/jours-passes
{
  timeout 2h nice -n 19 python3 jours-passes.py /var/www/donnees/climato/data $DEST $([ "$1" = tout ] && echo 1800) || echo "$(date -u +%FT%TZ) jours-passes en échec"
} >> maj.log 2>&1
