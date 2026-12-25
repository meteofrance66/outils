#!/bin/bash
# Vagues de chaleur et de froid (SIM2) : mise à jour de nuit sur VPS3.1, servie par https://data.alertes-meteo.com/vagues-sim2/
# Puis gelées, nuits tropicales, fortes chaleurs, canicules et records de l'année, servis par https://data.alertes-meteo.com/temperatures-sim2/
# Puis précipitations et sécheresses, servies par https://data.alertes-meteo.com/precipitations-sim2/
# Puis pluie des derniers jours et normale de chaque jour, servies par https://data.alertes-meteo.com/pluie-normale-sim2/
# Puis humidité des sols de chaque jour depuis 1959, servie par https://data.alertes-meteo.com/sols-sim2/
# Puis pluie et températures additionnées depuis le 1er janvier, chaque année depuis 1958, servies par https://data.alertes-meteo.com/cumuls-sim2/
# Puis moyennes de chaque département, mois par mois depuis 1959 : https://data.alertes-meteo.com/cumuls-sim2/departements-mois.json
# Puis heures à moins de 7,2°C de chaque station depuis 2010, servies par https://data.alertes-meteo.com/froid-horaire/
# crontab (Europe/Paris) : 55 5 * * * /opt/vagues-sim2/lancer.sh
# Refait l'année en cours (et la précédente en janvier et février), puis les vagues et les indicateurs de toutes les mailles. Rien n'est remplacé
# en cas d'échec. departements.json (département de chaque maille) vient de departements.py, lancé une fois sur le PC ; mailles-hors-france.json, du site (src/lib/carte-meteo).
# maj.log donne une ligne de résultat par partie : « vagues-sim2 ok » (ou « en échec »), puis, après des vagues réussies seulement,
# « temperatures-sim2 ok », « precipitations-sim2 ok », « pluie-normale-sim2 ok », « sols-sim2 ok », « cumuls-sim2 ok » et « departements-mois ok » (ou « en échec »). Mona (GSNOTES, tools/mona-agent/donnees-nuit.mjs)
# surveille ces lignes.
cd /opt/vagues-sim2 || exit 1
exec 9>/tmp/vagues-sim2.lock; flock -n 9 || exit 0
CIBLE=/var/www/donnees/vagues-sim2
TEMPERATURES=/var/www/donnees/temperatures-sim2
PRECIPITATIONS=/var/www/donnees/precipitations-sim2
PLUIE_NORMALE=/var/www/donnees/pluie-normale-sim2
SOLS=/var/www/donnees/sols-sim2
CUMULS=/var/www/donnees/cumuls-sim2
FROID=/var/www/donnees/froid-horaire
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
    if timeout 1h nice -n 19 python3 indicateurs.py temp grille.json departements.json seuils-canicule.json indicateurs \
      && [ "$(ls indicateurs/m/*.json | wc -l)" = 9892 ] && [ -s indicateurs/index.json ] \
      && rsync -a --delay-updates indicateurs/m/ $TEMPERATURES/m/ \
      && rsync -a --delay-updates indicateurs/grille.json indicateurs/index.json $TEMPERATURES/; then
      echo "$(date -u +%FT%TZ) temperatures-sim2 ok"
    else
      echo "$(date -u +%FT%TZ) temperatures-sim2 en échec"
    fi
    if timeout 1h nice -n 19 python3 precipitations.py temp grille.json precipitations \
      && [ "$(ls precipitations/m/*.json | wc -l)" = 9892 ] && [ -s precipitations/index.json ] \
      && rsync -a --delay-updates precipitations/m/ $PRECIPITATIONS/m/ \
      && rsync -a --delay-updates precipitations/grille.json precipitations/index.json $PRECIPITATIONS/; then
      echo "$(date -u +%FT%TZ) precipitations-sim2 ok"
    else
      echo "$(date -u +%FT%TZ) precipitations-sim2 en échec"
    fi
    if timeout 1h nice -n 19 python3 pluie-normale.py temp grille.json departements.json pluie-normale \
      && [ -s pluie-normale/normales.bin.gz ] && [ -s pluie-normale/index.json ] && mkdir -p $PLUIE_NORMALE \
      && rsync -a --delay-updates pluie-normale/ $PLUIE_NORMALE/; then
      echo "$(date -u +%FT%TZ) pluie-normale-sim2 ok"
    else
      echo "$(date -u +%FT%TZ) pluie-normale-sim2 en échec"
    fi
    # Les jours d'abord, index.json (dernier jour connu) ensuite.
    if timeout 1h nice -n 19 python3 sols.py temp grille.json departements.json sols \
      && [ "$(ls sols/j/*.bin.gz | wc -l)" = 366 ] && [ -s sols/index.json ] && mkdir -p $SOLS/j \
      && rsync -a --delay-updates sols/j/ $SOLS/j/ \
      && rsync -a --delay-updates sols/grille.json sols/index.json $SOLS/; then
      echo "$(date -u +%FT%TZ) sols-sim2 ok"
    else
      echo "$(date -u +%FT%TZ) sols-sim2 en échec"
    fi
    if timeout 1h nice -n 19 python3 cumuls.py temp grille.json departements.json cumuls \
      && [ "$(ls cumuls/*/*.bin.gz | wc -l)" = 2562 ] && [ -s cumuls/index.json ] && mkdir -p $CUMULS \
      && rsync -a --delay-updates cumuls/rr cumuls/t cumuls/tn cumuls/tx cumuls/gel cumuls/chaud cumuls/etp $CUMULS/ \
      && rsync -a --delay-updates cumuls/grille.json cumuls/index.json $CUMULS/; then
      echo "$(date -u +%FT%TZ) cumuls-sim2 ok"
    else
      echo "$(date -u +%FT%TZ) cumuls-sim2 en échec"
    fi
    # Moyennes des départements, mois par mois ; s'arrête si les sols et les sommes ne finissent pas le même jour.
    if timeout 10m nice -n 19 python3 departements-mois.py cumuls sols mailles-hors-france.json departements-mois.json \
      && rsync -a --delay-updates departements-mois.json $CUMULS/; then
      echo "$(date -u +%FT%TZ) departements-mois ok"
    else
      echo "$(date -u +%FT%TZ) departements-mois en échec"
    fi
  else
    echo "$(date -u +%FT%TZ) vagues-sim2 en échec"
  fi
  # Heures de froid des vergers (stations horaires) : sans lien avec SIM ; rien à refaire d'avril à septembre.
  if timeout 1h nice -n 19 python3 froid.py froid && [ -s froid/heures.bin.gz ] && [ -s froid/index.json ] && mkdir -p $FROID \
    && rsync -a --delay-updates froid/heures.bin.gz froid/index.json $FROID/; then
    echo "$(date -u +%FT%TZ) froid-horaire ok"
  else
    echo "$(date -u +%FT%TZ) froid-horaire en échec"
  fi
} >> maj.log 2>&1
