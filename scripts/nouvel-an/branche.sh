#!/usr/bin/env bash
# Fichiers du Nouvel An sur la branche donnees-nouvel-an (GitHub Actions) :
#   branche.sh reprendre            copie dans /tmp/nouvel-an les fichiers de la branche (ceux du site s'ils n'y sont pas ou s'ils vont moins loin)
#   branche.sh publier "<message>"  remplace la branche par les fichiers de /tmp/nouvel-an
set -euo pipefail
FICHIERS="nouvel-an.json nouvel-an-pression.json"
D=/tmp/nouvel-an
case "$1" in
  reprendre)
    mkdir -p "$D"
    git fetch --quiet --depth 1 origin donnees-nouvel-an 2>/dev/null && B=FETCH_HEAD || B=
    for f in $FICHIERS; do
      cp "public/$f" "$D/$f"
      if [ -n "$B" ] && git show "$B:$f" > "$D/$f.branche" 2>/dev/null; then
        # La branche ne l'emporte que si elle va au moins aussi loin que le site (dernière année).
        if python3 -c "import json,sys; d=lambda p: max(x['a'] for x in json.load(open(p))['annees']); sys.exit(0 if d('$D/$f.branche') >= d('public/$f') else 1)"; then
          mv "$D/$f.branche" "$D/$f"
        fi
      fi
      rm -f "$D/$f.branche"
    done
    ls -la "$D"
    ;;
  publier)
    git config user.name "github-actions[bot]"
    git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
    git checkout --quiet --orphan publication
    git rm -rf --quiet .
    for f in $FICHIERS; do cp "$D/$f" "$f"; done
    git add $FICHIERS
    git commit --quiet -m "$2"
    git push --quiet --force origin HEAD:donnees-nouvel-an
    ;;
esac
