#!/bin/bash
# Fissures des maisons et surchauffe des logements (Studio Presse d’outils) : chaque matin, après /opt/vagues-sim2.
# crontab (Europe/Paris) : 45 6 * * * /opt/logements/lancer.sh
# Code 3 : cartes par année faites, prévision absente.
cd /opt/logements || exit 1
exec 9> verrou
flock -n 9 || exit 0
DEST=/var/www/donnees/logements
mkdir -p "$DEST"
{
  timeout 30m nice -n 15 /opt/meteo-monde/venv/bin/python logements.py /opt/vagues-sim2/temp /opt/vagues-sim2/sols/grille.json argiles.json sortie
  code=$?
  if { [ $code = 0 ] || [ $code = 3 ]; } && rsync -a --delay-updates sortie/fissures sortie/chaleur sortie/argiles.json sortie/grille.json "$DEST/" && rsync -a sortie/index.json "$DEST/" && [ $code = 0 ]; then
    echo "$(date -u +%FT%TZ) logements ok"
  else
    echo "$(date -u +%FT%TZ) logements en échec"
  fi
} >> maj.log 2>&1
