#!/usr/bin/env python3
"""
Humidité des sols (Actu, « Sécheresse des sols ») : indice SWI de chaque maille SIM2 de 8 km, rangé par jour du calendrier, à partir des
valeurs quotidiennes écrites par extraire.py (swi, millièmes). Un seul petit fichier donne ainsi la valeur d'un jour, sa normale et sa place
parmi toutes les années à la même date.

Sorties dans SORTIE :
  j/MM-JJ.bin.gz   une ligne de 9892 valeurs (ordre de grille.json) par année depuis PREMIERE, jusqu'à la dernière qui a ce jour : millièmes,
                   16 bits signés petit-boutistes, -32768 si la valeur manque (29 février des années ordinaires)
  grille.json      pour chaque maille : [Lambert II étendu x, y (hm), latitude, longitude, [départements]]
  index.json       première année, premier et dernier jours, écrit en dernier

Usage : sols.py DOSSIER GRILLE.json DEPARTEMENTS.json SORTIE
        La première fois, toutes les années ; ensuite, seulement l'année en cours et la précédente (les fichiers inchangés restent en place).
"""
import array
import datetime as dt
import gzip
import json
import os
import sys
from multiprocessing import get_context

VIDE = -32768
# 1958 commence en août.
PREMIERE = 1959
CLES = [(dt.date(2020, 1, 1) + dt.timedelta(days=d)).strftime('%m-%d') for d in range(366)]

# Partagés avec les processus de calcul (fixés avant leur création).
N = 0
ANNEES = {}
SORTIE = ''


def lire(dossier, a):
    """Valeurs de l'année `a` : {« MM-JJ » : octets de la ligne}."""
    with gzip.open(os.path.join(dossier, f'swi-{a}.bin.gz')) as g:
        x = g.read()
    pas = 2 * N
    assert len(x) % pas == 0, a
    return {(dt.date(a, 1, 1) + dt.timedelta(days=d)).strftime('%m-%d'): x[d * pas:(d + 1) * pas] for d in range(len(x) // pas)}


def ranger(cle):
    """Écrit le fichier d'un jour du calendrier s'il change ; vrai s'il a été écrit."""
    chemin = os.path.join(SORTIE, 'j', f'{cle}.bin.gz')
    pas = 2 * N
    avant = b''
    if os.path.exists(chemin):
        with gzip.open(chemin) as g:
            avant = g.read()
    lignes = [avant[k:k + pas] for k in range(0, len(avant), pas)]
    for a in sorted(ANNEES):
        ligne = ANNEES[a].get(cle)
        k = a - PREMIERE
        if ligne is None:
            # Jour à venir : rien. 29 février d'une année ordinaire déjà passée : ligne vide.
            if cle != '02-29' or '03-01' not in ANNEES[a]:
                continue
            ligne = array.array('h', [VIDE] * N).tobytes()
        if k < len(lignes):
            lignes[k] = ligne
        else:
            assert k == len(lignes), f'{cle} : année absente avant {a}'
            lignes.append(ligne)
    apres = b''.join(lignes)
    if apres == avant:
        return False
    with gzip.open(chemin + '.tmp', 'wb', compresslevel=6) as g:
        g.write(apres)
    os.replace(chemin + '.tmp', chemin)
    return True


def main():
    global N, ANNEES, SORTIE
    dossier, grille, departements, SORTIE = sys.argv[1:5]
    points = json.load(open(grille))['points']
    deps = json.load(open(departements))
    N = len(points)
    assert len(deps) == N
    os.makedirs(os.path.join(SORTIE, 'j'), exist_ok=True)
    derniere = max(a for a in range(PREMIERE, dt.date.today().year + 1) if os.path.exists(os.path.join(dossier, f'swi-{a}.bin.gz')))
    fait = os.path.exists(os.path.join(SORTIE, 'index.json')) and len(os.listdir(os.path.join(SORTIE, 'j'))) >= 366
    ANNEES = {a: lire(dossier, a) for a in range(derniere - 1 if fait else PREMIERE, derniere + 1)}
    fin = dt.date(derniere, 1, 1) + dt.timedelta(days=len(ANNEES[derniere]) - 1)
    # « fork » : les processus héritent des années lues.
    with get_context('fork').Pool(int(os.environ.get('PROCESSUS', '4'))) as pool:
        ecrits = sum(pool.imap_unordered(ranger, CLES, chunksize=4))
    json.dump({'points': [[*p, d] for p, d in zip(points, deps)]}, open(os.path.join(SORTIE, 'grille.json'), 'w'), separators=(',', ':'))
    json.dump({'maj': dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds'), 'premiere': PREMIERE, 'debut': f'{PREMIERE}-01-01', 'fin': fin.isoformat(), 'mailles': N},
              open(os.path.join(SORTIE, 'index.json'), 'w'))
    print('humidité des sols :', ecrits, 'jours du calendrier écrits, jusqu’au', fin, flush=True)


if __name__ == '__main__':
    main()
